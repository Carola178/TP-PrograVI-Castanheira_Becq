import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
    Router,
    RouterOutlet,
    RouterLink,
    RouterLinkActive
} from '@angular/router';
import { RolServicio } from '../../services/rolServicio';

@Component({
    selector: 'app-admin',
    standalone: true,
    imports: [
        CommonModule,
        RouterOutlet,
        RouterLink,
        RouterLinkActive
    ],
    templateUrl: './admin.html',
    styleUrl: './admin.css'
})
export class Admin implements OnInit {

    permisos: string[] = [];
    cargando: boolean = true;
    error: string = '';

    constructor(
        private rolServicio: RolServicio,
        private router: Router,
        private cdr: ChangeDetectorRef
    ) {}

    async ngOnInit(): Promise<void> {
        await this.cargarPermisos();
    }

    async cargarPermisos(): Promise<void> {
        this.cargando = true;
        this.error = '';

        try {
            this.permisos =
                await this.rolServicio.obtenerMisPermisos();

            console.log('Permisos administrativos:', this.permisos);

            const rutaActual = this.router.url.split('?')[0];

            if (rutaActual === '/admin' || rutaActual === '/admin/') {

                const modulos = [
                    'funciones',
                    'peliculas',
                    'candy',
                    'descuentos',
                    'propuestas',
                    'reportes',
                    'validar_qr'
                ];

                const primerModulo = modulos.find(
                    modulo => this.permisos.includes(modulo)
                );

                if (primerModulo) {

                    if (primerModulo === 'validar_qr') {

                        await this.router.navigate(['/validar-qr']);

                    } else {

                        await this.router.navigate([
                            '/admin',
                            primerModulo
                        ]);

                    }

                } else {

                    this.error =
                        'No tenés módulos disponibles.';

                }
            }

        } catch (error) {

            console.error('Error al cargar permisos:', error);

            this.permisos = [];

            this.error =
                'No se pudieron cargar los permisos administrativos.';

        } finally {

            this.cargando = false;
            this.cdr.detectChanges();

        }
    }

    tienePermiso(modulo: string): boolean {
        return this.permisos.includes(modulo);
    }
}