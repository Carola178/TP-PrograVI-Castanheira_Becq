import { Component, inject } from '@angular/core';
import {RouterOutlet, RouterLink, RouterLinkActive, Router} from '@angular/router';
import { AsyncPipe } from '@angular/common';
import { Auth } from './services/auth';
import { RolServicio } from './services/rolServicio';
import {from, of, switchMap, startWith, catchError, shareReplay} from 'rxjs';

interface AccesoAdministrativo {
  nombre: string;
  ruta: string;
}

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AsyncPipe],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private auth = inject(Auth);
  private router = inject(Router);
  private rolServicio = inject(RolServicio);

  usuario$ = this.auth.currentUser$;

  private modulosAdministrativos: Record<string, AccesoAdministrativo> = {

    peliculas: {
      nombre: 'Gestión de Películas',
      ruta: '/admin/peliculas'
    },

    funciones: {
      nombre: 'Gestión de Funciones',
      ruta: '/admin/funciones'
    },

    candy: {
      nombre: 'Gestión de Candy',
      ruta: '/admin/candy'
    },

    descuentos: {
      nombre: 'Gestión de Descuentos',
      ruta: '/admin/descuentos'
    },

    propuestas: {
      nombre: 'Gestión de Propuestas',
      ruta: '/admin/propuestas'
    },

    reportes: {
      nombre: 'Reportes',
      ruta: '/admin/reportes'
    },

    validar_qr: {
      nombre: 'Validar QR',
      ruta: '/validar-qr'
    }
  };

  get mostrarNavbar(): boolean {
    const rutaActual = this.router.url.split(/[?#]/)[0];
    return !['/', '/login', '/registro'].includes(rutaActual);
  }

  get estaEnAdmin(): boolean {

    const rutaActual = this.router.url.split(/[?#]/)[0];
    return rutaActual === '/admin' ||
            rutaActual.startsWith('/admin/') ||
            rutaActual === '/validar-qr';
  }

  accesoAdministrativo$ = this.usuario$.pipe(

    switchMap(usuario => {

      if (!usuario) {
        return of(null);
      }

      return from(this.obtenerAccesoAdministrativo()).pipe(
        startWith(null),
        catchError(error => {
          console.error(
            'Error al verificar permisos administrativos:',
            error
          );
          return of(null);
        })
      );
    }),
    shareReplay({
      bufferSize: 1,
      refCount: true
    })
  );

  private async obtenerAccesoAdministrativo():
    Promise<AccesoAdministrativo | null> {
    const esAdmin = await this.auth.esAdmin();
    if (esAdmin) {
      return {
        nombre: 'Panel de administración',
        ruta: '/admin'
      };
    }

    const permisos = await this.rolServicio.obtenerMisPermisos();
    const modulosPermitidos = [...new Set(permisos)]
      .filter(modulo =>
        Object.prototype.hasOwnProperty.call(
          this.modulosAdministrativos,
          modulo
        )
      );

    if (modulosPermitidos.length === 0) {
      return null;
    }

    if (modulosPermitidos.length === 1) {
      return this.modulosAdministrativos[
        modulosPermitidos[0]
      ];
    }
    return {
      nombre: 'Panel de administración',
      ruta: '/admin'
    };
  }

  async onCerrarSesion(): Promise<void> {
    await this.auth.signOut();
  }
}