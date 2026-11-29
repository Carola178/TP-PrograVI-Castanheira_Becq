export interface NotificacionData {
    id: number;
    usuario_id: number;
    funcion_id: number | null;
    compra_id: number | null;
    tipo: string;
    titulo: string;
    mensaje: string;
    credito_acreditado: number | null;
    leida: boolean;
    created_at: string;
}