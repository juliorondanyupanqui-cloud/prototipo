import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    calcularTarifaServidor,
    REGEX_CELULAR_PERU,
    REGEX_EMAIL
} from '../src/utils/motorBackend.js';

describe('Motor de Tarifas y Validaciones — La Videna', () => {
    it('calcula correctamente una reserva completa en Turno Día (Futsal)', () => {
        const res = calcularTarifaServidor('2026-12-20', '10:00', 2, 30, 60);
        assert.equal(res.horasDia, 2);
        assert.equal(res.horasNoche, 0);
        assert.equal(res.precioTotal, 60);
        assert.equal(res.horaFin, '12:00');
        assert.equal(res.cruzoMedianoche, false);
    });

    it('divide correctamente un turno mixto Día/Noche (17:00 a 19:00)', () => {
        const res = calcularTarifaServidor('2026-12-20', '17:00', 2, 30, 60);
        assert.equal(res.horasDia, 1);
        assert.equal(res.horasNoche, 1);
        assert.equal(res.subtotalDia, 30);
        assert.equal(res.subtotalNoche, 60);
        assert.equal(res.precioTotal, 90);
        assert.equal(res.horaFin, '19:00');
    });

    it('soporta bloques de media hora en cambio de turno (17:30 por 1.5h)', () => {
        const res = calcularTarifaServidor('2026-12-20', '17:30', 1.5, 30, 60);
        assert.equal(res.horasDia, 0.5);
        assert.equal(res.horasNoche, 1);
        assert.equal(res.precioTotal, 75);
        assert.equal(res.horaFin, '19:00');
    });

    it('detecta cruce de medianoche en horario nocturno 24h (23:00 a 01:00)', () => {
        const res = calcularTarifaServidor('2026-12-20', '23:00', 2, 30, 35);
        assert.equal(res.horasDia, 0);
        assert.equal(res.horasNoche, 2);
        assert.equal(res.precioTotal, 70);
        assert.equal(res.horaFin, '01:00');
        assert.equal(res.cruzoMedianoche, true);
    });

    it('valida celulares peruanos (9 dígitos iniciando en 9) y correos', () => {
        assert.equal(REGEX_CELULAR_PERU.test('982494280'), true);
        assert.equal(REGEX_CELULAR_PERU.test('882494280'), false);
        assert.equal(REGEX_CELULAR_PERU.test('98249428'), false);
        assert.equal(REGEX_EMAIL.test('admin@lavidena.pe'), true);
        assert.equal(REGEX_EMAIL.test('correo-invalido'), false);
    });
});