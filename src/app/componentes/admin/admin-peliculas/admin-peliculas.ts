import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PeliculaServicio } from '../../../services/peliculaServicio';
import { PropuestasServicio } from '../../../services/propuestaServicio';
import { PeliculaData } from '../../../models/peliculaData';
import { PropuestaPeliculaData } from '../../../models/propuestaPeliculaData';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-admin-peliculas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-peliculas.html',
  styleUrls: ['./admin-peliculas.css']
})
export class AdminPeliculas implements OnInit {

  peliculas: PeliculaData[] = [];

  propuestasPendientes: PropuestaPeliculaData[] = [];

  propuestaSeleccionada: PropuestaPeliculaData | null = null;

  nuevaPelicula: Omit<PeliculaData, 'id'> =
    this.obtenerFormularioVacio();

  editandoId: number | null = null;

  mensajeRespuesta: {
    exito: boolean;
    texto: string;
  } | null = null;

  cargando = false;
  cargandoPropuestas = false;
  errorPropuestas = '';

  constructor(
    private peliculaServicio: PeliculaServicio,
    private propuestasServicio: PropuestasServicio,
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute
  ) {}

  async ngOnInit(): Promise<void> {
    await Promise.all([
      this.cargarPeliculas(),
      this.cargarPropuestasPendientes()
    ]);
    const propuestaId =
      this.route.snapshot.queryParamMap.get('propuestaId');
    if (propuestaId) {
      const propuesta = this.propuestasPendientes.find(
        p => p.id === propuestaId
      );
      if (propuesta) {
        this.seleccionarPropuesta(propuesta);
      }
    }
  }

  async cargarPeliculas(): Promise<void> {
    this.cargando = true;
    try {
      this.peliculas =
        await this.peliculaServicio.getPeliculas();
    } catch (error) {
      console.error('Error al cargar películas:', error);
      this.mensajeRespuesta = {
        exito: false,
        texto: 'No se pudieron cargar las películas.'
      };
    } finally {
      this.cargando = false;
      this.cdr.detectChanges();
    }
  }


  async cargarPropuestasPendientes(): Promise<void> {
    this.cargandoPropuestas = true;
    this.errorPropuestas = '';

    try {
      this.propuestasPendientes =
        await this.propuestasServicio
          .obtenerPropuestasAceptadasPendientes();
    } catch (error) {
      console.error(
        'Error al cargar propuestas aceptadas:',
        error
      );
      this.errorPropuestas = error instanceof Error
        ? error.message
        : 'No se pudieron cargar las propuestas aceptadas.';
    } finally {
      this.cargandoPropuestas = false;
      this.cdr.detectChanges();
    }
  }

  seleccionarPropuesta(
    propuesta: PropuestaPeliculaData
  ): void {
    if (this.cargando) return;
    if (
      propuesta.estado !== 'aceptada' ||
      propuesta.pelicula_id != null
    ) {
      return;
    }
    this.editandoId = null;
    this.mensajeRespuesta = null;
    this.limpiarFormularioPelicula();
    this.propuestaSeleccionada = propuesta;
    this.nuevaPelicula.titulo = propuesta.titulo;
    this.nuevaPelicula.sinopsis = propuesta.descripcion;
    this.cdr.detectChanges();
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }

  seleccionarParaEditar(pelicula: PeliculaData): void {
    if (!pelicula.id || this.cargando) return;
    this.propuestaSeleccionada = null;
    this.mensajeRespuesta = null;
    this.editandoId = pelicula.id;
    this.nuevaPelicula = {
      titulo: pelicula.titulo,
      sinopsis: pelicula.sinopsis || '',
      duracionMinutos: pelicula.duracionMinutos,
      imagenUrl: pelicula.imagenUrl || '',
      generos: pelicula.generos || '',
      EsteProximamente: pelicula.EsteProximamente || false,
      fechaEstreno: pelicula.fechaEstreno || '',
      enPreventa: pelicula.enPreventa || false,
      precio: pelicula.precio,
      precioPreventa: pelicula.precioPreventa || 0,
      sala: pelicula.sala,
      esMayor18: pelicula.esMayor18 || false,
      horarios: pelicula.horarios
    };

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }

  async guardarPelicula(): Promise<void> {
    if (this.cargando) return;
    this.mensajeRespuesta = null;
    if (
      !this.nuevaPelicula.titulo.trim() ||
      !Number.isFinite(
        Number(this.nuevaPelicula.duracionMinutos)
      ) ||
      Number(this.nuevaPelicula.duracionMinutos) <= 0
    ) {
      this.mensajeRespuesta = {
        exito: false,
        texto: 'El título y una duración válida son obligatorios.'
      };
      return;
    }
    this.cargando = true;

    try {
      let resultado = false;
      let mensajeExito = '';

      if (this.editandoId) {
        const peliculaActualizada: PeliculaData = {
          id: this.editandoId,
          ...this.nuevaPelicula
        };
        resultado =
          await this.peliculaServicio.actualizarPelicula(
            peliculaActualizada
          );
        mensajeExito =
          'Película actualizada exitosamente.';

      } else if (this.propuestaSeleccionada) {
        const peliculaId =
          await this.peliculaServicio.crearPeliculaDesdePropuesta(
            this.propuestaSeleccionada.id,
            this.nuevaPelicula
          );
        resultado = peliculaId > 0;
        mensajeExito =
          'Película registrada exitosamente desde la propuesta aceptada.';

      } else {
        const creada =
          await this.peliculaServicio.crearPelicula(
            this.nuevaPelicula
          );
        resultado = Boolean(creada);
        mensajeExito =
          'Película registrada exitosamente.';
      }

      if (resultado) {
        this.mensajeRespuesta = {
          exito: true,
          texto: mensajeExito
        };
        this.cancelarEdicion();
        await Promise.all([
          this.cargarPeliculas(),
          this.cargarPropuestasPendientes()
        ]);
      } else {
        this.mensajeRespuesta = {
          exito: false,
          texto: 'No se pudo guardar la película.'
        };
      }
    } catch (error) {
      console.error('Error al guardar película:', error);
      this.mensajeRespuesta = {
        exito: false,
        texto: error instanceof Error
          ? error.message
          : 'Ocurrió un error al guardar la película.'
      };
    } finally {
      this.cargando = false;
      this.cdr.detectChanges();
    }
  }

  cancelarPropuesta(): void {
    if (this.cargando) return;
    this.propuestaSeleccionada = null;
    this.editandoId = null;
    this.mensajeRespuesta = null;
    this.limpiarFormularioPelicula();
  }

  cancelarEdicion(): void {
    this.editandoId = null;
    this.propuestaSeleccionada = null;
    this.limpiarFormularioPelicula();
  }

  limpiarFormularioPelicula(): void {
    this.nuevaPelicula =
      this.obtenerFormularioVacio();
  }

  private obtenerFormularioVacio(): Omit<PeliculaData, 'id'> {
    return {
      titulo: '',
      sinopsis: '',
      duracionMinutos: 120,
      imagenUrl: '',
      generos: '',
      EsteProximamente: false,
      fechaEstreno: '',
      enPreventa: false,
      precio: 35000,
      precioPreventa: 0,
      sala: 'sala 1',
      esMayor18: false
    };
  }

  async borrarPelicula(id?: number): Promise<void> {
    if (!id || this.cargando) return;
    if (!confirm('¿Estás seguro de eliminar esta película?')) {
      return;
    }
    this.cargando = true;

    try {
      const ok =
        await this.peliculaServicio.eliminarPelicula(id);
      if (ok) {
        this.mensajeRespuesta = {
          exito: true,
          texto: 'Película eliminada correctamente.'
        };
        await Promise.all([
          this.cargarPeliculas(),
          this.cargarPropuestasPendientes()
        ]);
      } else {
        this.mensajeRespuesta = {
          exito: false,
          texto: 'No se pudo eliminar la película.'
        };
      }
    } catch (error) {
      console.error('Error al eliminar película:', error);
      this.mensajeRespuesta = {
        exito: false,
        texto: 'No se pudo eliminar la película.'
      };
    } finally {
      this.cargando = false;
      this.cdr.detectChanges();
    }
  }
}