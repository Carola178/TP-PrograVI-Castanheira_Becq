export interface FuncionData {
    id: number;
    pelicula_id: number;
    sala: string;
    fecha: string;
    horario: string;
    estado: 'ACTIVA' | 'SUSPENDIDA' | 'CANCELADA';
    created_at?: string;
}