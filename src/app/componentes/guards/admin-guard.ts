import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../../services/auth';
import { RolServicio } from '../../services/rolServicio';

export const adminGuard: CanActivateFn = async (ruta, estado) => {

    const auth = inject(Auth);
    const router = inject(Router);
    const rolServicio = inject(RolServicio);
    console.log('Intentando ingresar a:', estado.url);
    try {
        const usuario = await auth.getUsuarioActual();
        if (!usuario) {
            console.log('No existe una sesión activa');
            return router.createUrlTree(['/login']);
        }

        const esAdmin = await auth.esAdmin();
        if (esAdmin) {
            console.log('Acceso de administrador general permitido');
            return true;
        }

        const tienePermisos =
            await rolServicio.tieneAccesoAdministrativo();
        if (tienePermisos) {
            console.log('Acceso por rol personalizado permitido');
            return true;
        }
        console.log('Acceso al administrador denegado');
        return router.createUrlTree(['/cartelera']);
    } catch (error) {
        console.error('Error al verificar permisos:', error);
        return router.createUrlTree(['/cartelera']);
    }
};