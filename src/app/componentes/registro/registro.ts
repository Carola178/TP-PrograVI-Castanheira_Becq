import { Component, signal } from '@angular/core';
import { Auth } from '../../services/auth';
import {
    FormControl,
    FormGroup,
    Validators,
    ReactiveFormsModule
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { validarFechaNacimiento } from '../validators/fechaNacimiento';

@Component({
    imports: [
        ReactiveFormsModule,
        CommonModule,
        RouterLink
    ],
    selector: 'app-registro',
    styleUrl: './registro.css',
    templateUrl: './registro.html',
})
export class Registro {

    mostrarModalRegistro = signal(false);
    mostrarPassword = false;
    registrando = signal(false);
    confirmacionPendiente = signal(false);
    errorMessage = signal<string | null>(null);

    registroModel = new FormGroup({

        nombre: new FormControl('', {
            validators: [
                Validators.required,
                Validators.minLength(3),
                Validators.maxLength(20),
                Validators.pattern(
                    '^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ ]+$'
                )
            ]
        }),

        apellido: new FormControl('', {
            validators: [
                Validators.required,
                Validators.minLength(3),
                Validators.maxLength(20),
                Validators.pattern(
                    '^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ ]+$'
                )
            ]
        }),

        email: new FormControl('', {
            validators: [
                Validators.required,
                Validators.email,
                Validators.maxLength(100)
            ]
        }),

        fechaNacimiento: new FormControl('', {
            validators: [
                Validators.required,
                validarFechaNacimiento()
            ]
        }),

        tipoSangre: new FormControl('', {
            validators: [
                Validators.required,
                Validators.pattern('^(A|B|AB|O|0)[+-]$')
            ]
        }),

        colorOjos: new FormControl('', {
            validators: [
                Validators.required,
                Validators.minLength(3),
                Validators.maxLength(15),
                Validators.pattern(
                    '^[a-zA-ZáéíóúÁÉÍÓÚñÑ /]+$'
                )
            ]
        }),

        diasVacaciones: new FormControl('', {
            validators: [
                Validators.required,
                Validators.min(0),
                Validators.max(365),
                Validators.pattern('^[0-9]+$')
            ]
        }),

        password: new FormControl('', {
            validators: [
                Validators.required,
                Validators.minLength(3),
                Validators.maxLength(12)
            ]
        })

    });

    constructor(
        private auth: Auth,
        private router: Router
    ) {}

    // Mostrar u ocultar contraseña

    alternarPassword(): void {

        this.mostrarPassword = !this.mostrarPassword;

    }

    // Validar campos

    campoInvalido(campo: string): boolean {

        const control = this.registroModel.get(campo);

        return !!(
            control &&
            control.invalid &&
            (control.touched || control.dirty)
        );
    }

    // Obtener mensaje de error

    obtenerError(campo: string): string {

        const control = this.registroModel.get(campo);

        if (!control || !control.errors) return '';

        if (control.hasError('required')) {
            return 'Este campo es obligatorio.';
        }

        if (control.hasError('minlength')) {

            const minimo =
                control.errors['minlength'].requiredLength;

            return `Debe tener al menos ${minimo} caracteres.`;
        }

        if (control.hasError('maxlength')) {

            const maximo =
                control.errors['maxlength'].requiredLength;

            return `No puede superar los ${maximo} caracteres.`;
        }

        if (control.hasError('email')) {
            return 'Ingresá un correo electrónico válido. Ej: usuario@gmail.com';
        }

        if (control.hasError('fechaInvalida')) {
            return 'Ingresá una fecha válida en formato DD/MM/AAAA.';
        }

        if (control.hasError('fechaFutura')) {
            return 'La fecha de nacimiento no puede ser futura.';
        }

        if (control.hasError('min')) {
            return 'El valor no puede ser negativo.';
        }

        if (control.hasError('max')) {
            return 'El valor no puede superar 365.';
        }

        if (control.hasError('pattern')) {

            switch (campo) {

                case 'nombre':
                case 'apellido':

                    return 'Solo se permiten letras y espacios, sin números ni símbolos.';

                case 'diasVacaciones':

                    return 'Ingresá un número entero.';

                case 'email':

                    return 'Ingresá un correo electrónico válido.';

                default:

                    return 'El formato ingresado no es válido.';
            }
        }

        return 'Revisá el valor ingresado.';
    }

    // Formatear fecha de nacimiento

    formatearFecha(event: Event): void {

        const input = event.target as HTMLInputElement;

        let numeros = input.value
            .replace(/\D/g, '')
            .slice(0, 8);

        if (numeros.length > 4) {

            numeros =
                numeros.slice(0, 2) + '/' +
                numeros.slice(2, 4) + '/' +
                numeros.slice(4);

        } else if (numeros.length > 2) {

            numeros =
                numeros.slice(0, 2) + '/' +
                numeros.slice(2);

        }

        this.registroModel.controls.fechaNacimiento
            .setValue(numeros);
    }

    // Formatear nombre y apellido

    formatearNombre(campo: 'nombre' | 'apellido'): void {

        const control = this.registroModel.get(campo);

        if (!control || !control.value) return;

        const texto = control.value;

        const textoFormateado = texto.replace(
            /(^|\s)([a-záéíóúñ])/gi,
            (_coincidencia, espacio, letra) =>
                espacio + letra.toLocaleUpperCase('es-AR')
        );

        if (texto !== textoFormateado) {

            control.setValue(
                textoFormateado,
                { emitEvent: false }
            );

        }
    }

    // Registrar usuario

    async onSubmit(event: Event): Promise<void> {

        event.preventDefault();

        if (this.registrando() || this.mostrarModalRegistro()) {
            return;
        }

        this.errorMessage.set(null);

        if (this.registroModel.invalid) {

            this.registroModel.markAllAsTouched();

            return;
        }

        this.registrando.set(true);

        const credenciales = this.registroModel.getRawValue();

        try {

            const resultado = await this.auth.signUp(
                credenciales.nombre!,
                credenciales.apellido!,
                credenciales.email!,
                credenciales.fechaNacimiento!,
                credenciales.tipoSangre!,
                credenciales.colorOjos!,
                Number(credenciales.diasVacaciones),
                credenciales.password!
            );

            if (resultado.error || !resultado.data?.user) {

                console.error(
                    'Error al registrar el usuario:',
                    resultado.error
                );

                this.errorMessage.set(
                    'No se pudo registrar el usuario.'
                );

                return;
            }

            this.confirmacionPendiente.set(
                !resultado.data.session
            );

            // Mostrar el modal de registro exitoso

            this.mostrarModalRegistro.set(true);

        } catch (error) {

            console.error(
                'Error durante el registro:',
                error
            );

            this.errorMessage.set(
                'Ocurrió un error inesperado durante el registro.'
            );

        } finally {

            this.registrando.set(false);

        }
    }

    // Continuar al login después del registro

    async continuarAlLogin(): Promise<void> {

        if (this.registrando()) return;

        this.registrando.set(true);
        this.errorMessage.set(null);

        try {

            // Supabase puede iniciar sesión automáticamente
            // al registrar una cuenta.

            if (!this.confirmacionPendiente()) {
                await this.auth.signOut();
            }

            const navegacionCorrecta =
                await this.router.navigate(['/login']);

            if (navegacionCorrecta) {

                this.mostrarModalRegistro.set(false);

            } else {

                this.errorMessage.set(
                    'No se pudo acceder al inicio de sesión.'
                );

            }

        } catch (error) {

            console.error(
                'Error al continuar al login:',
                error
            );

            this.errorMessage.set(
                'No se pudo acceder al inicio de sesión.'
            );

        } finally {

            this.registrando.set(false);

        }
    }
}