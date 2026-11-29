import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PeliculaData } from '../../models/peliculaData';
import { PeliculaServicio } from '../../services/peliculaServicio';
import { CompraServicio } from '../../services/compraServicio';
import { ReseniaServicio } from '../../services/reseniaServicio';
import { Resenia } from '../../models/reseniaData';
import { Auth } from '../../services/auth';
import { TiempoTranscurridoPipe } from '../../pipes/tiempo-transcurrido-pipe';
import { FuncionData } from '../../models/funcionData';
import { FuncionServicio } from '../../services/funcionServicio';

@Component({
  selector: 'app-pelicula',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TiempoTranscurridoPipe],
  templateUrl: './pelicula.html',
  styleUrl: './pelicula.css'
})
export class Pelicula implements OnInit {

  pelicula: PeliculaData | null = null;
  cargando: boolean = true;

  funciones: FuncionData[] = [];
  fechasDisponibles: string[] = [];
  fechaSeleccionada: string = '';
  funcionSeleccionada: FuncionData | null = null;
  errorFunciones: string = '';

  resenias: Resenia[] = [];
  promedioCalificaciones: number = 0;
  cantidadResenias: number = 0;
  calificacionSeleccionada: number = 0;
  textoComentario: string = '';
  publicandoResenia: boolean = false;
  mensajeError: string = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private peliculaServicio: PeliculaServicio,
    private compraServicio: CompraServicio,
    private reseniaServicio: ReseniaServicio,
    private auth: Auth,
    private cdr: ChangeDetectorRef,
    private funcionServicio: FuncionServicio
  ) {}

  async ngOnInit() {
      const id = this.route.snapshot.paramMap.get('id');
      const funcionId = this.route.snapshot.queryParamMap.get('funcionId');
      const esReubicacion =
          this.route.snapshot.queryParamMap.get('reubicacion') === 'true';
      if (id) {
          this.pelicula =
              await this.peliculaServicio.getPeliculaPorId(id);
          if (this.pelicula) {
              await this.cargarFunciones(Number(id));
              if (esReubicacion && funcionId) {
                  const funcion = this.funciones.find(
                      f => Number(f.id) === Number(funcionId)
                          && f.estado === 'ACTIVA'
                  );
                  if (funcion) {
                      this.seleccionarFecha(funcion.fecha);
                      this.seleccionarFuncion(funcion);
                      await this.iniciarCompra();
                  } else {
                      this.errorFunciones =
                          'La función seleccionada ya no está disponible.';
                  }
              }
              await this.cargarResenias(Number(id));
          }
      }
      this.cargando = false;
      this.cdr.detectChanges();
  }

  async cargarFunciones(peliculaId: number): Promise<void> {
    this.errorFunciones = '';

    try {
      const funciones =
        await this.funcionServicio.obtenerFuncionesPorPelicula(peliculaId);

      const ahora = new Date();

      this.funciones = funciones.filter(funcion => {
        const fechaHora = new Date(
          `${funcion.fecha}T${funcion.horario}-03:00`
        );

        return fechaHora > ahora;
      });

      // Obtiene las fechas sin repetirlas
      this.fechasDisponibles = [
        ...new Set(this.funciones.map(f => f.fecha))
      ];

      if (this.fechasDisponibles.length > 0) {
        this.seleccionarFecha(this.fechasDisponibles[0]);
      }

    } catch (error) {
      console.error('Error al cargar funciones:', error);
      this.errorFunciones = 'No se pudieron cargar las funciones.';
    }
  }

  // Selecciona una fecha
  seleccionarFecha(fecha: string): void {
    this.fechaSeleccionada = fecha;
    this.funcionSeleccionada = null;
  }

  // Obtiene las funciones correspondientes a la fecha seleccionada
  get funcionesPorFecha(): FuncionData[] {
    return this.funciones.filter(
      funcion => funcion.fecha === this.fechaSeleccionada
    );
  }

  // Selecciona una función específica
  seleccionarFuncion(funcion: FuncionData): void {
    this.funcionSeleccionada = funcion;
  }
    
  async cargarResenias(peliculaId: number) {
    try {
      this.resenias = await this.reseniaServicio.getReviewsByMovie(peliculaId);

      const resumen = await this.reseniaServicio.getMovieRatingSummary(peliculaId);

      this.promedioCalificaciones = resumen.average;
      this.cantidadResenias = resumen.count;

    } catch (error) {
      console.error('Error al cargar reseñas:', error);
    }
  }

  // Selecciona la cantidad de estrellas
  seleccionarCalificacion(estrella: number): void {
    this.calificacionSeleccionada = estrella;
  }

  // Valida y publica una reseña
  async publicarResenia() {

    if (this.publicandoResenia) return;

    if (this.calificacionSeleccionada < 1 ||
        this.calificacionSeleccionada > 5) {
      this.mensajeError = 'Debes seleccionar entre 1 y 5 estrellas.';
      return;
    }

    if (!this.textoComentario.trim()) {
      this.mensajeError = 'Escribe un comentario corto.';
      return;
    }

    if (!this.pelicula || !this.pelicula.id) return;

    this.publicandoResenia = true;
    this.mensajeError = '';

    try {
      const usuarioActual = await this.auth.getUsuarioActual();

      if (!usuarioActual) {
        this.mensajeError = 'Debes iniciar sesión para calificar.';
        return;
      }

      await this.reseniaServicio.addReview({
        peliculaId: Number(this.pelicula.id),
        usuarioId: usuarioActual.id,
        rating: this.calificacionSeleccionada,
        comentario: this.textoComentario.trim()
      });

      // Limpia el formulario después de publicar
      this.textoComentario = '';
      this.calificacionSeleccionada = 0;

      // Actualiza el listado de reseñas
      await this.cargarResenias(Number(this.pelicula.id));

    } catch (error: any) {

      console.error('Error al publicar la reseña:', error);

      if (error.code === '23505') {
        this.mensajeError = 'Ya has dejado una reseña para esta película.';
      } else {
        this.mensajeError = 'Error al publicar la reseña.';
      }

    } finally {
      this.publicandoResenia = false;
      this.cdr.detectChanges();
    }
  }


  async iniciarCompra(): Promise<void> {
    if (!this.pelicula || !this.funcionSeleccionada) return;

    if (this.pelicula.esMayor18) {
      const usuario = await this.auth.getUsuarioActual();

      if (!usuario?.fechaNacimiento) {
        alert('Debes iniciar sesión e indicar tu fecha de nacimiento.');
        return;
      }

      const nacimiento = new Date(usuario.fechaNacimiento);
      const hoy = new Date();

      let edad = hoy.getFullYear() - nacimiento.getFullYear();
      const mes = hoy.getMonth() - nacimiento.getMonth();

      if (mes < 0 ||
          (mes === 0 && hoy.getDate() < nacimiento.getDate())) {
        edad--;
      }

      if (!Number.isFinite(edad) || edad < 16) {
        alert('No cumples con la edad mínima requerida.');
        return;
      }
    }

    const funcion = this.funcionSeleccionada;

    this.compraServicio.seleccionarFuncion({
      ...this.pelicula,
      sala: funcion.sala,
      horarioElegido: funcion.horario.slice(0, 5) + ' hs'
    });

    this.compraServicio.funcionId = funcion.id;
    this.router.navigate(['/sala', funcion.id]);
  }

}