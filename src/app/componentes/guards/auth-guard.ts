import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../../services/auth';

export const authGuard: CanActivateFn = async () => {
    const auth = inject(Auth);
    const router = inject(Router);

    const { data: { user }, error } =
        await auth.supabase.auth.getUser();

    if (error || !user) {
        return router.createUrlTree(['/login']);
    }

    return true;
};