import { Component, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../../services/auth';

@Component({
    selector: 'app-admin-validar-qr',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './admin-validar-qr.html',
    styleUrl: './admin-validar-qr.css'
})
export class AdminValidarQr {

    codigo: string = '';
    tipo: 'ENTRADA' | 'CANDY' = 'ENTRADA';

    cargando: boolean = false;
    mensaje: string = '';
    exito: boolean = false;

    constructor(
        private auth: Auth,
        private cdr: ChangeDetectorRef
    ) {}

    async validarCodigo(): Promise<void> {

        if (this.cargando) {
            return;
        }

        this.mensaje = '';
        this.exito = false;

        if (!this.codigo.trim()) {
            this.mensaje = 'Debés ingresar un código.';
            return;
        }

        this.cargando = true;

        try {

            const { data, error } =
                await this.auth.supabase.rpc('validar_qr', {
                    p_codigo: this.codigo.trim(),
                    p_tipo: this.tipo
                });

            if (error) {
                throw error;
            }

            switch (data) {

                case 'ENTRADA_VALIDA':
                    this.exito = true;
                    this.mensaje = 'Entrada validada correctamente.';
                    break;

                case 'CANDY_VALIDO':
                    this.exito = true;
                    this.mensaje = 'Consumición validada correctamente.';
                    break;

                case 'QR_INVALIDO':
                    this.mensaje = 'El código ingresado no existe.';
                    break;

                case 'QR_YA_UTILIZADO':
                    this.mensaje = 'Este código ya fue utilizado.';
                    break;

                case 'COMPRA_NO_VALIDA':
                    this.mensaje = 'La compra no se encuentra vigente.';
                    break;

                case 'SIN_PRODUCTOS':
                    this.mensaje =
                        'La compra no contiene productos del tipo seleccionado.';
                    break;

                case 'SIN_PERMISOS':
                    this.mensaje =
                        'No tenés permisos para realizar esta validación.';
                    break;

                case 'TIPO_INVALIDO':
                    this.mensaje = 'Tipo de validación inválido.';
                    break;

                default:
                    this.mensaje = 'No se pudo validar el código.';
            }

        } catch (error) {

            console.error('Error al validar QR:', error);

            this.mensaje =
                'Ocurrió un error al validar el código.';

        } finally {

            this.cargando = false;
            this.cdr.detectChanges();
        }
    }

    limpiar(): void {
        this.codigo = '';
        this.mensaje = '';
        this.exito = false;
    }
}