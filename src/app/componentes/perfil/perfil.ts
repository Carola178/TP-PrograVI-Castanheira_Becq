import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { PerfilServicio } from '../../services/perfilServicio';
import { Auth } from '../../services/auth';
import { NotificacionData } from '../../models/notificacionData';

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

    cancelandoCompra: number | null = null;
    mensajeExito: string = '';
    listasEspera: any[] = [];
    cargandoListasEspera: boolean = false;
    errorListasEspera: string = '';

    notificaciones: NotificacionData[] = [];
    cargandoNotificaciones: boolean = false;
    errorNotificaciones: string = '';
    marcandoNotificacion: number | null = null;
    funcionesReubicacion: any[] = [];
    notificacionReubicacion: number | null = null;
    cargandoReubicacion: boolean = false;
    errorReubicacion: string = '';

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

            this.creditoDisponible =
                Number(this.usuario.creditoDisponible) || 0;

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

            await this.cargarListasEspera();
            await this.cargarNotificaciones();

        } catch (error) {

            console.error('Error al cargar perfil:', error);
            this.error = 'No se pudo cargar tu perfil.';

        } finally {

            this.cargando = false;
            this.cdr.detectChanges();

            console.log('Carga del perfil finalizada');
        }
    }

    // LISTAS DE ESPERA - RF35

    async cargarListasEspera(): Promise<void> {

        this.cargandoListasEspera = true;
        this.errorListasEspera = '';

        try {

            this.listasEspera =
                await this.perfilServicio.obtenerMisListasEspera();

            console.log(
                'Listas de espera obtenidas:',
                this.listasEspera
            );

        } catch (error) {

            console.error(
                'Error al cargar listas de espera:',
                error
            );

            this.listasEspera = [];

            this.errorListasEspera =
                'No se pudieron cargar tus listas de espera.';

        } finally {

            this.cargandoListasEspera = false;
            this.cdr.detectChanges();
        }
    }

    puedeCancelarCompra(compra: any): boolean {

        if (
            compra.estado !== 'CONFIRMADA' ||
            compra.qrEntradaValidado ||
            compra.qrCandyValidado
        ) {
            return false;
        }

        if (
            this.compraSeleccionada !== compra.id ||
            this.cargandoDetalle
        ) {
            return false;
        }

        const entrada = this.detallesCompra.find(
            detalle => detalle.tipo === 'ENTRADA'
        );

        if (!entrada?.fechaHoraFuncion) {
            return false;
        }

        const fechaFuncion = new Date(
            entrada.fechaHoraFuncion + '-03:00'
        ).getTime();

        const diferencia = fechaFuncion - Date.now();
        const dosHoras = 2 * 60 * 60 * 1000;

        return diferencia >= dosHoras;
    }

    async cancelarCompra(compra: any): Promise<void> {

        if (
            this.cancelandoCompra !== null ||
            !this.puedeCancelarCompra(compra)
        ) {
            return;
        }

        const confirmar = window.confirm(
            '¿Estás seguro de que querés cancelar esta compra? ' +
            'El importe correspondiente se acreditará como saldo disponible.'
        );

        if (!confirmar) {
            return;
        }

        this.cancelandoCompra = compra.id;
        this.error = '';
        this.mensajeExito = '';

        try {

            const resultado =
                await this.perfilServicio.cancelarCompra(compra.id);

            this.compraSeleccionada = null;
            this.detallesCompra = [];

            await this.cargarPerfil();

            const credito = Number(
                resultado.creditoDevuelto
            ).toLocaleString('es-AR', {
                style: 'currency',
                currency: 'ARS'
            });

            this.mensajeExito =
                `Compra cancelada correctamente. ` +
                `Se acreditaron ${credito} a tu cuenta.`;

        } catch (error: any) {

            console.error('Error al cancelar compra:', error);

            this.error =
                error?.message ||
                'No se pudo cancelar la compra.';

        } finally {

            this.cancelandoCompra = null;
            this.cdr.detectChanges();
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

    // NOTIFICACIONES - RF38

async cargarNotificaciones(): Promise<void> {

    if (!this.usuario?.id) {
        return;
    }

    this.cargandoNotificaciones = true;
    this.errorNotificaciones = '';

    try {

        this.notificaciones =
            await this.perfilServicio.obtenerNotificaciones(
                this.usuario.id
            );

        console.log(
            'Notificaciones obtenidas:',
            this.notificaciones
        );

    } catch (error) {

        console.error(
            'Error al cargar notificaciones:',
            error
        );

        this.notificaciones = [];

        this.errorNotificaciones =
            'No se pudieron cargar tus notificaciones.';

    } finally {

        this.cargandoNotificaciones = false;
        this.cdr.detectChanges();
    }
}

get cantidadNotificacionesSinLeer(): number {

    return this.notificaciones.filter(
        notificacion => !notificacion.leida
    ).length;
}

    async marcarComoLeida(
        notificacion: NotificacionData
    ): Promise<void> {
        if (
            notificacion.leida ||
            this.marcandoNotificacion !== null
        ) {
            return;
        }
        this.marcandoNotificacion = notificacion.id;
        this.errorNotificaciones = '';
        try {
            await this.perfilServicio.marcarNotificacionComoLeida(
                notificacion.id
            );
            notificacion.leida = true;
        } catch (error) {
            console.error(
                'Error al marcar notificación como leída:',
                error
            );
            this.errorNotificaciones =
                'No se pudo marcar la notificación como leída.';
        } finally {
            this.marcandoNotificacion = null;
            this.cdr.detectChanges();
        }
    }

    puedeReubicarse(notificacion: NotificacionData): boolean {
        return notificacion.tipo === 'FUNCION_CANCELADA';
    }
    async verFuncionesReubicacion(
        notificacion: NotificacionData
    ): Promise<void> {
        if (this.cargandoReubicacion) {
            return;
        }
        if (this.notificacionReubicacion === notificacion.id) {
            this.notificacionReubicacion = null;
            this.funcionesReubicacion = [];
            this.errorReubicacion = '';
            return;
        }
        this.notificacionReubicacion = notificacion.id;
        this.funcionesReubicacion = [];
        this.cargandoReubicacion = true;
        this.errorReubicacion = '';
        try {
            this.funcionesReubicacion =
                await this.perfilServicio.obtenerFuncionesReubicacion(
                    notificacion.id
                );
            console.log(
                'Funciones disponibles para reubicación:',
                this.funcionesReubicacion
            );
        } catch (error) {
            console.error(
                'Error al obtener funciones de reubicación:',
                error
            );
            this.errorReubicacion =
                'No se pudieron cargar las funciones disponibles.';
        } finally {
            this.cargandoReubicacion = false;
            this.cdr.detectChanges();
        }
    }

    seleccionarFuncionReubicacion(funcion: any): void {
        this.router.navigate(
            ['/cartelera/pelicula', funcion.pelicula_id],
            {
                queryParams: {
                    funcionId: funcion.funcion_id,
                    reubicacion: true
                }
            }
        );
    }
}