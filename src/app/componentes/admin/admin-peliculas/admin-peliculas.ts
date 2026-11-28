import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PeliculaServicio } from '../../../services/peliculaServicio';
import { PeliculaData } from '../../../models/peliculaData';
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

  nuevaPelicula: Omit<PeliculaData, 'id'> =
    this.obtenerFormularioVacio();

  editandoId: number | null = null;

  mensajeRespuesta: {
    exito: boolean;
    texto: string;
  } | null = null;

  cargando: boolean = false;

  constructor(
    private peliculaServicio: PeliculaServicio,
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.cargarPeliculas();

    // Precarga los datos de una propuesta aceptada
    this.route.queryParams.subscribe(params => {

      const titulo = params['titulo'];
      const descripcion = params['descripcion'];

      if (titulo && descripcion) {

        this.editandoId = null;
        this.limpiarFormularioPelicula();

        this.nuevaPelicula.titulo = titulo;
        this.nuevaPelicula.sinopsis = descripcion;

        this.cdr.detectChanges();

        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      }
    });
  }

  // Obtiene las películas registradas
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

  // Precarga los datos para editar una película
  seleccionarParaEditar(pelicula: PeliculaData): void {

    if (!pelicula.id) return;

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
      esMayor18: pelicula.esMayor18 || false
    };

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }

  // Crea o actualiza una película
  async guardarPelicula(): Promise<void> {

    if (this.cargando) return;

    this.mensajeRespuesta = null;

    if (
      !this.nuevaPelicula.titulo.trim() ||
      this.nuevaPelicula.duracionMinutos <= 0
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

      if (this.editandoId) {

        const peliculaActualizada: PeliculaData = {
          id: this.editandoId,
          ...this.nuevaPelicula
        };

        resultado =
          await this.peliculaServicio.actualizarPelicula(
            peliculaActualizada
          );

      } else {

        const creada =
          await this.peliculaServicio.crearPelicula(
            this.nuevaPelicula
          );

        resultado = Boolean(creada);
      }

      if (resultado) {

        this.mensajeRespuesta = {
          exito: true,
          texto: this.editandoId
            ? 'Película actualizada exitosamente.'
            : 'Película registrada exitosamente.'
        };

        this.cancelarEdicion();
        await this.cargarPeliculas();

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
        texto: 'Ocurrió un error al guardar la película.'
      };

    } finally {
      this.cargando = false;
      this.cdr.detectChanges();
    }
  }

  cancelarEdicion(): void {
    this.editandoId = null;
    this.limpiarFormularioPelicula();
  }

  limpiarFormularioPelicula(): void {
    this.nuevaPelicula = this.obtenerFormularioVacio();
  }

  // Valores iniciales del formulario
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

  // Elimina una película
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

        await this.cargarPeliculas();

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