import { Routes } from '@angular/router';
import { adminGuard } from './componentes/guards/admin-guard';
import { authGuard } from './componentes/guards/auth-guard';
import { permisoGuard } from './componentes/guards/permiso-guard';

export const routes: Routes = [
    {
        path: '',
        redirectTo: 'login',
        pathMatch: 'full'
    },
    {
        path: 'cartelera',
        loadComponent: () =>
            import('./componentes/cartelera/cartelera')
                .then(m => m.Cartelera)
    },
    {
        path: 'cartelera/pelicula/:id',
        loadComponent: () =>
            import('./componentes/pelicula/pelicula')
                .then(m => m.Pelicula)
    },
    {
        path: 'candy',
        loadComponent: () =>
            import('./componentes/candy/candy')
                .then(m => m.Candy)
    },
    {
        path: 'login',
        loadComponent: () =>
            import('./componentes/login/login')
                .then(m => m.Login)
    },
    {
        path: 'registro',
        loadComponent: () =>
            import('./componentes/registro/registro')
                .then(m => m.Registro)
    },
    {
        path: 'sala/:funcionId',
        loadComponent: () =>
            import('./componentes/sala/sala')
                .then(m => m.Sala)
    },
    {
        path: 'pago',
        loadComponent: () =>
            import('./componentes/pago/pago')
                .then(m => m.Pago)
    },
    {
        path: 'perfil',
        canActivate: [authGuard],
        loadComponent: () =>
            import('./componentes/perfil/perfil')
                .then(m => m.Perfil)
    },
    {
        path: 'admin',
        loadComponent: () =>
            import('./componentes/admin/admin')
                .then(m => m.Admin),

        canActivate: [adminGuard],

        children: [
            {
                path: 'peliculas',
                canActivate: [permisoGuard],
                data: { modulo: 'peliculas' },
                loadComponent: () =>
                    import('./componentes/admin/admin-peliculas/admin-peliculas')
                        .then(m => m.AdminPeliculas)
            },
            {
                path: 'funciones',
                canActivate: [permisoGuard],
                data: { modulo: 'funciones' },
                loadComponent: () =>
                    import('./componentes/admin/admin-funciones/admin-funciones')
                        .then(m => m.AdminFunciones)
            },
            {
                path: 'candy',
                canActivate: [permisoGuard],
                data: { modulo: 'candy' },
                loadComponent: () =>
                    import('./componentes/admin/admin-candy/admin-candy')
                        .then(m => m.AdminCandy)
            },
            {
                path: 'descuentos',
                canActivate: [permisoGuard],
                data: { modulo: 'descuentos' },
                loadComponent: () =>
                    import('./componentes/admin/admin-descuentos/admin-descuentos')
                        .then(m => m.AdminDescuentos)
            },
            {
                path: 'propuestas',
                canActivate: [permisoGuard],
                data: { modulo: 'propuestas' },
                loadComponent: () =>
                    import('./componentes/admin/admin-propuestas/admin-propuestas')
                        .then(m => m.AdminPropuestas)
            },
            {
                path: 'reportes',
                canActivate: [permisoGuard],
                data: { modulo: 'reportes' },
                loadComponent: () =>
                    import('./componentes/admin/admin-reportes/admin-reportes')
                        .then(m => m.AdminReportes)
            }
        ]
    },
    {
        path: 'propuestas',
        loadComponent: () =>
            import('./componentes/propuestas/propuestas')
                .then(m => m.Propuestas)
    },
    {
        path: 'validar-qr',
        canActivate: [permisoGuard],
        data: { modulo: 'validar_qr' },
        loadComponent: () =>
            import('./componentes/admin/admin-validar-qr/admin-validar-qr')
                .then(m => m.AdminValidarQr)
    },
    {
        path: '**',
        redirectTo: 'login'
    }
];