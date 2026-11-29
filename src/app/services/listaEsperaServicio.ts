import { Injectable } from '@angular/core';
import { Auth } from './auth';

@Injectable({
    providedIn: 'root'
})
export class ListaEsperaServicio {

    constructor(private auth: Auth) {}

    private get supabase() {
        return this.auth.supabase;
    }

    async inscribirse(funcionId: number) {

        const { data, error } =
            await this.supabase.rpc(
                'inscribirse_lista_espera',
                {
                    p_funcion_id: funcionId
                }
            );

        if (error) {
            throw error;
        }

        return data;
    }
}