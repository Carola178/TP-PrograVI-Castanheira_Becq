import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router'; 
import { RealtimeChannel } from '@supabase/supabase-js';
import { SalaServicio } from '../../services/salaServicio';
import { Butaca } from '../../models/butacaData';
import { CompraServicio } from '../../services/compraServicio';
import { ListaEsperaServicio } from '../../services/listaEsperaServicio';
import { Auth } from '../../services/auth';

@Component({
  selector: 'app-sala',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sala.html',
  styleUrl: './sala.css'
})
export class Sala implements OnInit, OnDestroy {
  funcionId: number = 1;
  filasLetras: string[] = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T'];

  bloqueIzq: number[] = [1, 2, 3, 4];
  bloqueCentro: number[] = Array.from({ length: 20 }, (_, i) => i + 6);
  bloqueDer: number[] = [27, 28, 29, 30];

  matrizButacas: { [key: string]: Butaca } = {};
  asientosSeleccionados: Butaca[] = [];
  cargandoButacas: boolean = true;
  errorButacas: string = '';
  inscribiendoLista: boolean = false;
  inscriptoLista: boolean = false;

  posicionLista: number | null = null;

  mensajeLista: string = '';
  errorLista: string = '';
  private canalRealtime!: RealtimeChannel;

  readonly PRECIO_BASE = 25000;
  readonly RECARGO_VIP = 40000;
  readonly PRECIO_DISCAPACIDAD = 20000;

  constructor(
      private route: ActivatedRoute,
      private router: Router,
      private compraServicio: CompraServicio,
      private salaServicio: SalaServicio,
      private cdr: ChangeDetectorRef,
      private listaEsperaServicio: ListaEsperaServicio,
      private auth: Auth
  ) {}

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('funcionId');
    if (id) this.funcionId = Number(id);

    this.inicializarMapa();
    await this.cargarReservasExistentes();
    this.iniciarRealtime();
  }

inicializarMapa() {
  const filasVip = ['R', 'S', 'T']; 

  const filaDiscapacidad = 'J';
  const esDisc = (fila: string, col: number) => {
    return fila === filaDiscapacidad && (col >= 10 && col <= 20);
  };

  this.filasLetras.forEach(fila => {
    const esVip = filasVip.includes(fila);
    const totalCols = [...this.bloqueIzq, ...this.bloqueCentro, ...this.bloqueDer];

    totalCols.forEach(col => {
      const key = `${fila}-${col}`;
      const esDiscapacidad = esDisc(fila, col);
      
      let tipo: 'COMUN' | 'VIP' | 'DISCAPACIDAD' = 'COMUN';
      if (esVip) tipo = 'VIP';
      if (esDiscapacidad) tipo = 'DISCAPACIDAD';

      const precio = this.calcularPrecioButaca(tipo);

      this.matrizButacas[key] = {
        fila,
        columna: col,
        esVip,
        esDiscapacidad,
        tipo,
        precio,
        ocupada: false
      };
    });
  });
}

  calcularPrecioButaca(tipo: 'COMUN' | 'VIP' | 'DISCAPACIDAD'): number {
    switch (tipo) {
      case 'VIP':
        return this.PRECIO_BASE + this.RECARGO_VIP;
      case 'DISCAPACIDAD':
        return this.PRECIO_DISCAPACIDAD;
      default:
        return this.PRECIO_BASE;
    }
  }

  get totalPrecio(): number {
    return this.asientosSeleccionados.reduce((total, b) => total + (b.precio || this.PRECIO_BASE), 0);
  }

  get totalButacas(): number {
    return Object.keys(this.matrizButacas).length;
}

  get cantidadButacasOcupadas(): number {
      return Object.values(this.matrizButacas)
          .filter(butaca => butaca.ocupada).length;
  }

  get cantidadButacasDisponibles(): number {
      return this.totalButacas - this.cantidadButacasOcupadas;
  }

  get funcionAgotada(): boolean {
      return !this.cargandoButacas
          && !this.errorButacas
          && this.totalButacas > 0
          && this.cantidadButacasDisponibles === 0;
  }

  async cargarReservasExistentes() {
      this.cargandoButacas = true;
      this.errorButacas = '';

      try {
          const ocupadas =
              await this.salaServicio.getButacasOcupadas(
                  this.funcionId
              );

          // Restablecer el estado de todas las butacas
          Object.values(this.matrizButacas).forEach(butaca => {
              butaca.ocupada = false;
          });

          // Marcar las butacas actualmente ocupadas
          ocupadas.forEach((reserva: any) => {
              const key = `${reserva.fila}-${reserva.columna}`;

              if (this.matrizButacas[key]) {
                  this.matrizButacas[key].ocupada = true;
                  this.matrizButacas[key].seleccionada = false;
              }
          });

          // Quitar de la selección las butacas ocupadas
          this.asientosSeleccionados =
              this.asientosSeleccionados.filter(
                  butaca => !butaca.ocupada
              );

      } catch (error) {
          console.error('Error al cargar butacas:', error);

          this.errorButacas =
              'No se pudieron consultar las butacas disponibles.';

      } finally {
          this.cargandoButacas = false;
          this.cdr.detectChanges();
      }
  }

  iniciarRealtime() {
      this.canalRealtime =
          this.salaServicio.suscribirAButacas(
              this.funcionId,
              (payload) => {

                  if (
                      payload.eventType === 'INSERT' ||
                      payload.eventType === 'UPDATE' ||
                      payload.eventType === 'DELETE'
                  ) {
                      void this.cargarReservasExistentes();
                  }
              }
          );
  }

  toggleSeleccion(butaca: Butaca) {
    if (!butaca || butaca.ocupada) return;

    butaca.seleccionada = !butaca.seleccionada;
    if (butaca.seleccionada) {
      this.asientosSeleccionados.push(butaca);
    } else {
      this.asientosSeleccionados = this.asientosSeleccionados.filter(
        b => !(b.fila === butaca.fila && b.columna === butaca.columna)
      );
    }
  }

  async confirmarReserva() {
      if (
        this.cargandoButacas ||
        this.errorButacas ||
        this.funcionAgotada ||
        this.asientosSeleccionados.length === 0
    ) {
        return;
    }
      try {
          if (typeof this.compraServicio.seleccionarAsientos === 'function') {
              this.compraServicio.seleccionarAsientos(
                  [...this.asientosSeleccionados]
              );
          } else {
              this.compraServicio.asientosSeleccionados =
                  [...this.asientosSeleccionados];
          }

          this.compraServicio.funcionId = this.funcionId;

          await this.router.navigate(['/candy'], {
              queryParams: { modo: 'compra' }
          });

      } catch (err) {
          console.error(err);
          alert('Ocurrió un error al continuar con la compra.');
      }
  }

  
  async inscribirseListaEspera(): Promise<void> {

    if (
        !this.funcionAgotada ||
        this.inscribiendoLista ||
        this.inscriptoLista
    ) {
        return;
    }

    this.inscribiendoLista = true;
    this.errorLista = '';
    this.mensajeLista = '';

    try {

        const { data: { user }, error } =
            await this.auth.supabase.auth.getUser();

        if (error || !user) {

            alert(
                'Debés iniciar sesión para inscribirte en la lista de espera.'
            );

            await this.router.navigate(['/login']);
            return;
        }

        const resultado =
            await this.listaEsperaServicio.inscribirse(
                this.funcionId
            );

        this.inscriptoLista = true;
        this.posicionLista = resultado.posicion;

        this.mensajeLista =
            'Te inscribiste correctamente en la lista de espera.';

    } catch (error: any) {

        console.error(
            'Error al inscribirse en lista de espera:',
            error
        );

        this.errorLista =
            error?.message ||
            'No se pudo realizar la inscripción.';

    } finally {

        this.inscribiendoLista = false;
        this.cdr.detectChanges();
    }
}

  volverAPelicula(): void {
    const pelicula = this.compraServicio.peliculaSeleccionada;

    if (pelicula?.id != null) {
        this.router.navigate(['/cartelera/pelicula', pelicula.id]);
    } else {
        this.router.navigate(['/cartelera']);
    }
  }

  ngOnDestroy() {
    if (this.canalRealtime) {
      this.canalRealtime.unsubscribe();
    }
  }
}