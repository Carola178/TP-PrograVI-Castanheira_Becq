import { Injectable } from '@angular/core';
import { Auth } from './auth';

@Injectable({
    providedIn: 'root'
    })
    export class Roles {

    constructor(private auth: Auth) {}

    private get supabase() {
        return this.auth.supabase;
    }

    async obtenerPermisos() {
        const { data, error } = await this.supabase
        .from('permisos')
        .select('*')
        .order('id');

        if (error) throw error;
        return data ?? [];
    }

    async obtenerRoles() {
        const { data, error } = await this.supabase
        .from('roles')
        .select(`
            *,
            rol_permiso (
            permiso_id,
            permisos (
                id,
                modulo,
                descripcion
            )
            )
        `)
        .order('id');

        if (error) throw error;
        return data ?? [];
    }

    async obtenerUsuarios() {
        const { data, error } = await this.supabase
        .from('Usuarios')
        .select('id, nombre, apellido, email, rol')
        .eq('rol', 'cliente')
        .not('auth_id', 'is', null)
        .order('nombre');
        
        if (error) throw error;
        return data ?? [];
    }
}