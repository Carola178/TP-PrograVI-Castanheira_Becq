import { Component, inject } from '@angular/core';
import { RouterOutlet, RouterLink, Router } from '@angular/router';
import { AsyncPipe } from '@angular/common';
import { Auth } from './services/auth';
import { from, of, switchMap, startWith, catchError } from 'rxjs';

@Component({
  imports: [RouterOutlet, RouterLink, AsyncPipe],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {

  private auth = inject(Auth);
  private router = inject(Router);

  usuario$ = this.auth.currentUser$;

  get estaEnAdmin(): boolean {
    return this.router.url === '/admin' ||
          this.router.url.startsWith('/admin/');
  }

  esAdministrador$ = this.usuario$.pipe(
    switchMap(usuario => {
      if (!usuario) {
        return of(false);
      }

      return from(this.auth.esAdmin()).pipe(
        startWith(false),
        catchError(error => {
          console.error('Error al verificar el rol:', error);
          return of(false);
        })
      );
    })
  );

  async onCerrarSesion(): Promise<void> {
    await this.auth.signOut();
    this.router.navigate(['/login']);
  }
}