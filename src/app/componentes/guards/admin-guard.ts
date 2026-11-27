import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../../services/auth';

export const adminGuard: CanActivateFn = async (ruta, estado) => {
    const auth = inject(Auth);
    const router = inject(Router);

    console.log('Intentando ingresar a:', estado.url);

    const usuario = await auth.getUsuarioActual();

    if (!usuario) {
        console.log('No existe una sesión activa');
        return router.createUrlTree(['/login']);
    }

    const tienePermisosAdmin = await auth.esAdmin();

    if (tienePermisosAdmin) {
        console.log('Acceso al administrador permitido');
        return true;
    }

    console.log('Acceso al administrador denegado');

    return router.createUrlTree(['/cartelera']);
};