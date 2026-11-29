import { Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { ReplaySubject, Observable } from 'rxjs';
import { PeliculaData } from '../models/peliculaData';
import { Auth } from './auth';

@Injectable({
  providedIn: 'root'
})
export class PeliculaServicio {

  private supabase: SupabaseClient;

  private peliculasSubject = new ReplaySubject<PeliculaData[]>(1);

  public peliculas$: Observable<PeliculaData[]> =
    this.peliculasSubject.asObservable();

  private horariosPorDefecto: string[] = [
    '16:00 hs',
    '19:00 hs',
    '22:00 hs'
  ];

  constructor(private auth: Auth) {
    this.supabase = this.auth.supabase;
  }

  // Formatear los datos recuperados desde Supabase
  private formatearPelicula(p: any): PeliculaData {

    return {
      id: p.id,
      titulo: p.titulo,
      sinopsis: p.sinopsis,
      duracionMinutos: p.duracionMinutos ?? p.duracion_minutos,
      imagenUrl: p.imagenUrl ?? p.imagen_url,
      generos: p.generos,
      EsteProximamente: p.EsteProximamente,
      fechaEstreno: p.fechaEstreno,
      enPreventa: p.enPreventa,
      precio: p.precio,
      precioPreventa: p.precioPreventa,
      sala: p.sala,
      esMayor18: p.esMayor18 ?? p.es_mayor_18 ?? false,

      // RF22 - Puntos necesarios para canjear una entrada
      puntos_canje: Number(p.puntos_canje) || 0,

      horarios: p.horarios && p.horarios.length > 0
        ? p.horarios
        : this.horariosPorDefecto
    };
  }

  async getPeliculas(): Promise<PeliculaData[]> {

    const { data, error } = await this.supabase
      .from('Peliculas')
      .select('*');

    if (error) {
      console.error(
        'Error al cargar películas desde Supabase:',
        error
      );
      return [];
    }

    const listaFormateada = (data || []).map(
      p => this.formatearPelicula(p)
    );

    this.peliculasSubject.next(listaFormateada);

    return listaFormateada;
  }

  async getPeliculaPorId(
    id: string | number
  ): Promise<PeliculaData | null> {

    const { data, error } = await this.supabase
      .from('Peliculas')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error || !data) {
      console.error(
        `Error al obtener película con id ${id}:`,
        error
      );
      return null;
    }

    return this.formatearPelicula(data);
  }

  private prepararPayload(
    pelicula: Omit<PeliculaData, 'id'>
  ) {

    return {
      titulo: pelicula.titulo || 'Sin título',
      sinopsis: pelicula.sinopsis || '',
      duracionMinutos: Number(pelicula.duracionMinutos) || 120,
      imagenUrl: pelicula.imagenUrl || '',
      generos: pelicula.generos || '',
      EsteProximamente: Boolean(pelicula.EsteProximamente),

      fechaEstreno: pelicula.fechaEstreno ||
        new Date().toISOString().split('T')[0],

      enPreventa: Boolean(pelicula.enPreventa),
      precio: Number(pelicula.precio) || 35000,
      precioPreventa: Number(pelicula.precioPreventa) || 0,
      sala: pelicula.sala || 'sala 1',
      esMayor18: Boolean(pelicula.esMayor18),

      // RF22 - Guardar puntos solamente si fueron informados
      ...(pelicula.puntos_canje !== undefined
        ? {
            puntos_canje: Math.max(
              0,
              Math.floor(Number(pelicula.puntos_canje) || 0)
            )
          }
        : {}),

      horarios: pelicula.horarios && pelicula.horarios.length > 0
        ? pelicula.horarios
        : this.horariosPorDefecto
    };
  }

  async crearPelicula(
    nuevaPeli: Omit<PeliculaData, 'id'>
  ): Promise<PeliculaData | null> {

    const payload = this.prepararPayload(nuevaPeli);

    const { data, error } = await this.supabase
      .from('Peliculas')
      .insert([payload])
      .select()
      .single();

    if (error) {
      console.error(
        'Error al registrar película en Supabase:',
        error
      );
      return null;
    }

    await this.getPeliculas();

    return this.formatearPelicula(data);
  }

  async crearPeliculaDesdePropuesta(
    propuestaId: string,
    nuevaPeli: Omit<PeliculaData, 'id'>
  ): Promise<number> {

    if (!propuestaId) {
      throw new Error(
        'No se proporcionó una propuesta válida.'
      );
    }

    const payload = this.prepararPayload(nuevaPeli);

    const { data, error } = await this.supabase
      .rpc('registrar_pelicula_desde_propuesta', {
        p_propuesta_id: propuestaId,
        p_pelicula: payload
      });

    if (error) {
      console.error(
        'Error al registrar película desde propuesta:',
        error
      );
      throw new Error(error.message);
    }

    const peliculaId = Number(data);

    if (!Number.isSafeInteger(peliculaId) || peliculaId <= 0) {
      throw new Error(
        'No se recibió un ID de película válido.'
      );
    }

    await this.getPeliculas();

    return peliculaId;
  }

  async actualizarPelicula(
    pelicula: PeliculaData
  ): Promise<boolean> {

    if (!pelicula.id) {
      console.error(
        'No se proporcionó un ID válido para actualizar'
      );
      return false;
    }

    const { id, ...datosSinId } = pelicula;

    const payload = this.prepararPayload(datosSinId);

    const { error } = await this.supabase
      .from('Peliculas')
      .update(payload)
      .eq('id', Number(id));

    if (error) {
      console.error(
        'Error al actualizar película:',
        error
      );
      return false;
    }

    await this.getPeliculas();

    return true;
  }

  async eliminarPelicula(id: number): Promise<boolean> {

    const { error } = await this.supabase
      .from('Peliculas')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(
        'Error al eliminar película:',
        error
      );
      return false;
    }

    await this.getPeliculas();

    return true;
  }
}