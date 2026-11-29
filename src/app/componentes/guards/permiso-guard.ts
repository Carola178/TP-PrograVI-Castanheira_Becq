import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../../services/auth';
import { RolServicio } from '../../services/rolServicio';

export const permisoGuard: CanActivateFn = async (ruta, estado) => {

    const auth = inject(Auth);
    const router = inject(Router);
    const rolServicio = inject(RolServicio);

    try {
        const usuario = await auth.getUsuarioActual();
        if (!usuario) {
            return router.createUrlTree(['/login']);
        }
        const modulo = ruta.data['modulo'];

        if (!modulo) {
            return router.createUrlTree(['/cartelera']);
        }
        const esAdmin = await auth.esAdmin();

        if (esAdmin) {
            return true;
        }

        const tienePermiso =
            await rolServicio.tienePermiso(modulo);
        if (tienePermiso) {
            console.log('Acceso permitido al módulo:', modulo);
            return true;
        }
        console.log('Acceso denegado al módulo:', modulo);
        return router.createUrlTree(['/cartelera']);
    } catch (error) {
        console.error('Error al verificar permiso:', error);
        return router.createUrlTree(['/cartelera']);
    }
};