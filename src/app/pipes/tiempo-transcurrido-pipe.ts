import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'tiempoTranscurrido',
  standalone: true
})
export class TiempoTranscurridoPipe implements PipeTransform {

  transform(fecha: string | Date | undefined): string {
    if (!fecha) return '';

    const fechaComentario = new Date(fecha).getTime();
    if (isNaN(fechaComentario)) return '';

    const fechaActual = Date.now();
    const segundos = Math.max(
      0,
      Math.floor((fechaActual - fechaComentario) / 1000)
    );

    const minutos = Math.floor(segundos / 60);
    const horas = Math.floor(minutos / 60);
    const dias = Math.floor(horas / 24);
    const meses = Math.floor(dias / 30);
    const anios = Math.floor(dias / 365);

    if (segundos < 60) {
      return 'Hace un instante';
    }

    if (minutos < 60) {
      return `Hace ${minutos} min`;
    }

    if (horas < 24) {
      return `Hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
    }

    if (dias < 30) {
      return `Hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
    }

    if (dias < 365) {
      return `Hace ${meses} ${meses === 1 ? 'mes' : 'meses'}`;
    }
    return `Hace ${anios} ${anios === 1 ? 'año' : 'años'}`;
  }
}