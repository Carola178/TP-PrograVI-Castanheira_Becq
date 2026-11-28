import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { PerfilServicio } from '../../services/perfilServicio';
import { Auth } from '../../services/auth';

@Component({
    selector: 'app-perfil',
    standalone: true,
    imports: [CommonModule, RouterLink],
    templateUrl: './perfil.html',
    styleUrl: './perfil.css'
})
export class Perfil implements OnInit {

    usuario: any = null;
    compras: any[] = [];

    puntosDisponibles: number = 0;
    creditoDisponible: number = 0;

    cargando: boolean = true;
    error: string = '';

    compraSeleccionada: number | null = null;
    detallesCompra: any[] = [];
    cargandoDetalle: boolean = false;

    constructor(
        private perfilServicio: PerfilServicio,
        private auth: Auth,
        private router: Router,
        private cdr: ChangeDetectorRef
    ) {}

    async ngOnInit(): Promise<void> {
        await this.cargarPerfil();
    }

    async cargarPerfil(): Promise<void> {

        this.cargando = true;
        this.error = '';

        try {

            const { data: { user }, error: errorAuth } =
                await this.auth.supabase.auth.getUser();

            if (errorAuth || !user) {
                this.router.navigate(['/login']);
                return;
            }

            this.usuario =
                await this.perfilServicio.obtenerPerfil(user.id);

            console.log('Perfil obtenido:', this.usuario);

            this.compras =
                await this.perfilServicio.obtenerCompras(
                    this.usuario.id
                );

            console.log('Compras obtenidas:', this.compras);

            this.puntosDisponibles =
                this.perfilServicio.calcularPuntosDisponibles(
                    this.compras
                );

            console.log('Puntos disponibles:', this.puntosDisponibles);

        } catch (error) {

            console.error('Error al cargar perfil:', error);
            this.error = 'No se pudo cargar tu perfil.';

        } finally {

            this.cargando = false;
            this.cdr.detectChanges();

            console.log('Carga del perfil finalizada');
        }
    }

    async verDetalleCompra(compraId: number): Promise<void> {

        if (this.compraSeleccionada === compraId) {
            this.compraSeleccionada = null;
            this.detallesCompra = [];
            this.cargandoDetalle = false;
            return;
        }

        this.compraSeleccionada = compraId;
        this.detallesCompra = [];
        this.cargandoDetalle = true;
        this.error = '';

        try {

            const detalles =
                await this.perfilServicio.obtenerDetalleCompra(
                    compraId,
                    this.compras
                );

            if (this.compraSeleccionada === compraId) {
                this.detallesCompra = detalles;
            }

        } catch (error) {

            console.error('Error al cargar detalle:', error);
            this.error = 'No se pudo obtener el detalle.';

        } finally {

            if (this.compraSeleccionada === compraId) {
                this.cargandoDetalle = false;
            }

            this.cdr.detectChanges();
        }
    }
}