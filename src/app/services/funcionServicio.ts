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

    // Obtiene una función específica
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

    // Obtiene todas las funciones para el administrador
    async obtenerTodasLasFunciones(): Promise<FuncionData[]> {

        const { data, error } = await this.auth.supabase
        .from('funciones')
        .select('*')
        .order('fecha', { ascending: true })
        .order('horario', { ascending: true });

        if (error) {
        console.error('Error al obtener funciones:', error);
        throw error;
        }

        return data || [];
    }

    // Crea una función
    async crearFuncion(
        funcion: Omit<FuncionData, 'id' | 'created_at'>
    ): Promise<FuncionData> {

        const { data, error } = await this.auth.supabase
        .from('funciones')
        .insert(funcion)
        .select()
        .single();

        if (error) {
        console.error('Error al crear función:', error);
        throw error;
        }

        return data;
    }

    // Obtiene la cantidad de usuarios en espera por función - RF36
async obtenerCantidadesListaEspera(): Promise<{
    funcion_id: number;
    cantidad_en_espera: number;
}[]> {

    const { data, error } = await this.auth.supabase.rpc(
        'obtener_cantidades_lista_espera'
    );

    if (error) {
        console.error(
            'Error al obtener cantidades de lista de espera:',
            error
        );

        throw error;
    }

    return data ?? [];
}

async cancelarFuncion(
    funcionId: number,
    estado: 'CANCELADA' | 'SUSPENDIDA'
) {
    const { data, error } = await this.auth.supabase.rpc(
        'cancelar_funcion',
        {
            p_funcion_id: funcionId,
            p_estado: estado
        }
    );
    if (error) {
        console.error(
            'Error al cancelar o suspender la función:',
            error
        );
        throw error;
    }
    if (!data?.exito) {
        throw new Error(
            'No se pudo cancelar o suspender la función.'
        );
    }
    return data;
    }
}