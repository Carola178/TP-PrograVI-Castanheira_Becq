import { Injectable } from '@angular/core';
import { Auth } from './auth';

@Injectable({
    providedIn: 'root'
})
export class RolServicio {

    constructor(private auth: Auth) {}

    private get supabase() {
        return this.auth.supabase;
    }

    async obtenerMisPermisos(): Promise<string[]> {
        const { data, error } = await this.supabase
            .rpc('obtener_mis_permisos');
        if (error) {
            console.error('Error al obtener permisos:', error);
            throw error;
        }
        return (data ?? []).map(
            (permiso: { modulo: string }) => permiso.modulo
        );
    }

    async tienePermiso(modulo: string): Promise<boolean> {
        const permisos = await this.obtenerMisPermisos();
        return permisos.includes(modulo);
    }

    async tieneAccesoAdministrativo(): Promise<boolean> {
        const permisos = await this.obtenerMisPermisos();
        return permisos.length > 0;
    }
}