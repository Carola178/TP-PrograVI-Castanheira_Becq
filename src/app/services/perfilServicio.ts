import { Injectable } from '@angular/core';
import { Auth } from './auth';
import { NotificacionData } from '../models/notificacionData';

@Injectable({
    providedIn: 'root'
})
export class PerfilServicio {

    constructor(private auth: Auth) {}

    private get supabase() {
        return this.auth.supabase;
    }

    async obtenerPerfil(authId: string) {

        const { data: usuario, error } =
            await this.supabase
                .from('Usuarios')
                .select('id, nombre, apellido, email, fechaNacimiento, creditoDisponible')
                .eq('auth_id', authId)
                .single();

        if (error || !usuario) {
            throw new Error('No se pudo obtener el perfil.');
        }

        return usuario;
    }

    async obtenerCompras(usuarioId: number) {

        const { data, error } = await this.supabase
            .from('compras')
            .select('*')
            .eq('usuarioId', usuarioId)
            .order('created_at', { ascending: false });

        if (error) {
            throw error;
        }

        return data ?? [];
    }

    async obtenerDetalleCompra(
        compraId: number,
        compras: any[]
    ) {

        const perteneceAlUsuario = compras.some(
            compra => compra.id === compraId
        );

        if (!perteneceAlUsuario) {
            throw new Error('La compra no pertenece al usuario.');
        }

        const { data, error } = await this.supabase
            .from('detalleCompras')
            .select(`
                *,
                pelicula:Peliculas(titulo),
                producto:Productos(nombre)
            `)
            .eq('compraId', compraId);

        if (error) {
            throw error;
        }

        return data ?? [];
    }

    calcularPuntosDisponibles(compras: any[]): number {

        const saldo = compras
            .filter(compra => compra.estado === 'CONFIRMADA')
            .reduce((total, compra) => {

                const ganados = Number(compra.puntosGanados) || 0;
                const usados = Number(compra.puntosUsados) || 0;

                return total + ganados - usados;

            }, 0);

        return Math.max(0, saldo);
    }

    async cancelarCompra(compraId: number) {

        const { data, error } = await this.supabase.rpc(
            'cancelar_compra',
            {
                p_compra_id: compraId
            }
        );

        if (error) {
            throw error;
        }

        if (!data?.exito) {
            throw new Error('No se pudo cancelar la compra.');
        }

        return data;
    }

    async obtenerMisListasEspera() {
        const { data, error } = await this.supabase.rpc(
            'obtener_mis_listas_espera'
        );
        if (error) {
            console.error(
                'Error al obtener las listas de espera:',
                error
            );
            throw error;
        }
        return data ?? [];
    }


    async obtenerNotificaciones(
        usuarioId: number
    ): Promise<NotificacionData[]> {
        const { data, error } = await this.supabase
            .from('notificaciones')
            .select('*')
            .eq('usuario_id', usuarioId)
            .order('created_at', { ascending: false });
        if (error) {
            console.error(
                'Error al obtener las notificaciones:',
                error
            );
            throw error;
        }
        return data ?? [];
    }

    async marcarNotificacionComoLeida(
        notificacionId: number
    ): Promise<void> {
        const { error } = await this.supabase
            .from('notificaciones')
            .update({ leida: true })
            .eq('id', notificacionId)
            .select('id')
            .single();

        if (error) {
            console.error(
                'Error al marcar la notificación como leída:',
                error
            );
            throw error;
        }
    }

    async obtenerFuncionesReubicacion(notificacionId: number) {
        const { data, error } = await this.supabase.rpc(
            'obtener_funciones_reubicacion',
            {
                p_notificacion_id: notificacionId
            }
        );
        if (error) {
            console.error(
                'Error al obtener funciones de reubicación:',
                error
            );
            throw error;
        }
        return data ?? [];
    }
}