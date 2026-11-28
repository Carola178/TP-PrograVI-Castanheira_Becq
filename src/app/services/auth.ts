import { Injectable } from '@angular/core';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { environment } from '../enviroments/enviroments';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
    providedIn: 'root'
    })
    export class Auth {
    public supabase: SupabaseClient;

    private currentUserSubject = new BehaviorSubject<User | null>(null);
    
    public currentUser$: Observable<User | null> = this.currentUserSubject.asObservable();

    constructor(private router: Router) {
        this.supabase = createClient(environment.supabaseUrl, environment.supabasePublishableKey);

        this.initAuthState();
    }

    private async initAuthState() {
        const { data: { session } } = await this.supabase.auth.getSession();
        this.currentUserSubject.next(session?.user ?? null);

        this.supabase.auth.onAuthStateChange((_event, session) => {
        this.currentUserSubject.next(session?.user ?? null);
        });
    }

    signIn(email: string, password: string) {
        return this.supabase.auth.signInWithPassword({ email, password });
    }

    signUp(
        nombre: string,
        apellido: string,
        email: string,
        fechaNacimiento: string,
        tipoSangre: string,
        colorOjos: string,
        diasVacaciones: number,
        password: string,
        rol: string = 'cliente' 
    ) {
        return this.supabase.auth.signUp({
        email,
        password,
        options: {
            data: {
            nombre,
            apellido,
            fechaNacimiento,
            tipoSangre,
            colorOjos,
            diasVacaciones,
            rol 
            }
        }
        });
    }

    async registrarEventoSesion(authId: string, email: string, evento: 'LOGIN' | 'LOGOUT') {
        const { error } = await this.supabase
        .from('historialSesiones')
        .insert([
            {
            authId: authId,
            email: email,
            evento: evento
            }
        ]);
        if (error) {
        console.error(`Error al registrar ${evento}:`, error);
        }
    }

    async signOut(): Promise<void> {
        const usuario = await this.getUsuarioActual();

        if (usuario) {
        await this.registrarEventoSesion(usuario.id, usuario.email || '', 'LOGOUT');
        }
        const { error } = await this.supabase.auth.signOut();
        if (error) {
        console.error('Error al cerrar sesión:', error.message);
        } else {
        this.router.navigate(['/login']);
        }
    }

    async getUsuarioActual() {
        const { data: { user }, error: authError } = await this.supabase.auth.getUser();
        if (authError || !user) {
        return null;
        }
        const { data: profile, error: profileError } = await this.supabase
        .from('Usuarios')
        .select('*')
        .eq('auth_id', user.id) 
        .maybeSingle();
        if (profileError) {
        console.error('Error al obtener el perfil:', profileError);
        }
        const fecha = profile ? (profile['fechaNacimiento'] || profile['FechaNacimiento'] || profile['fecha_nacimiento']) : null;
        return {
        ...user,
        fechaNacimiento: fecha
        };
    }

    async esAdmin(): Promise<boolean> {
        const { data: { user: usuario }, error: errorAuth } =
            await this.supabase.auth.getUser();

        if (errorAuth || !usuario) {
            console.error('Error de autenticación:', errorAuth);
            return false;
        }

        const { data: usuarioBD, error: errorBD } = await this.supabase
            .from('Usuarios')
            .select('id, auth_id, nombre, apellido, rol')
            .eq('auth_id', usuario.id)
            .maybeSingle();

        if (errorBD) {
            console.error('Error al consultar Usuarios:', errorBD);
            return false;
        }

        if (!usuarioBD) {
            console.error('No se encontró el usuario en la BD');
            return false;
        }

        const tienePermisosAdmin = usuarioBD.rol === 'admin';

        return tienePermisosAdmin;
    }


    async obtenerPerfilUsuario() {
    const { data: { user }, error: errorAuth } =
        await this.supabase.auth.getUser();

    if (errorAuth || !user) {
        return null;
    }
    const { data, error } = await this.supabase
        .from('Usuarios')
        .select('*')
        .eq('auth_id', user.id)
        .maybeSingle();
    if (error) {
        console.error('Error al obtener el perfil:', error);
        throw error;
    }
    return data;
    }
}