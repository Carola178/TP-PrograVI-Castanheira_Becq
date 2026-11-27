export interface Resenia {
  id?: number;
  created_at?: string;
  peliculaId: number;
  usuarioId: string;
  rating: number;
  comentario: string;

  Usuarios?: {
    nombre: string;
    apellido: string;
  } | null;
}