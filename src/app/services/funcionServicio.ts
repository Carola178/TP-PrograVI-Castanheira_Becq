import { Injectable } from '@angular/core';
import { FuncionData } from '../models/funcionData';
import { Auth } from './auth';

@Injectable({
    providedIn: 'root'
})
export class FuncionServicio {

    constructor(private auth: Auth) {}

    async obtenerFuncionesPorPelicula(
        peliculaId: number
    ): Promise<FuncionData[]> {

        const { data, error } = await this.auth.supabase
        .from('funciones')
        .select('*')
        .eq('pelicula_id', peliculaId)
        .eq('estado', 'ACTIVA')
        .order('fecha', { ascending: true })
        .order('horario', { ascending: true });

        if (error) {
        console.error('Error al obtener funciones:', error);
        throw error;
        }

        return data || [];
    }

    async obtenerFuncionPorId(
        funcionId: number
    ): Promise<FuncionData | null> {

        const { data, error } = await this.auth.supabase
        .from('funciones')
        .select('*')
        .eq('id', funcionId)
        .maybeSingle();

        if (error) {
        console.error('Error al obtener función:', error);
        throw error;
        }

        return data;
    }
}