/*
  Warnings:

  - A unique constraint covering the columns `[email]` on the table `usuarios` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "reservas" ADD COLUMN     "actualizado_por" INTEGER,
ADD COLUMN     "motivo_cancelacion" TEXT,
ADD COLUMN     "notas_adicionales" TEXT,
ALTER COLUMN "codigo_ticket" SET DATA TYPE TEXT,
ALTER COLUMN "fecha_programada" SET DATA TYPE TEXT,
ALTER COLUMN "hora_inicio" SET DATA TYPE TEXT,
ALTER COLUMN "hora_fin" SET DATA TYPE TEXT,
ALTER COLUMN "estado" SET DEFAULT 'PENDIENTE_VALIDACION',
ALTER COLUMN "estado" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "email" TEXT,
ADD COLUMN     "no_shows" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "password_hash" TEXT,
ALTER COLUMN "nombre_completo" SET DATA TYPE TEXT,
ALTER COLUMN "telefono" SET DATA TYPE TEXT;

-- CreateTable
CREATE TABLE "pagos" (
    "id_pago" SERIAL NOT NULL,
    "id_reserva" INTEGER NOT NULL,
    "monto" DECIMAL(8,2) NOT NULL,
    "metodo_pago" VARCHAR(20) NOT NULL DEFAULT 'YAPE',
    "numero_operacion" VARCHAR(50),
    "estado_pago" VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    "motivo_anulacion" TEXT,
    "verificado_por" INTEGER,
    "fecha_pago" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagos_pkey" PRIMARY KEY ("id_pago")
);

-- CreateTable
CREATE TABLE "bloqueos_horario" (
    "id_bloqueo" SERIAL NOT NULL,
    "id_cancha" INTEGER NOT NULL,
    "fecha_programada" TEXT NOT NULL,
    "hora_inicio" TEXT NOT NULL,
    "hora_fin" TEXT NOT NULL,
    "inicio_timestamp" BIGINT NOT NULL,
    "fin_timestamp" BIGINT NOT NULL,
    "motivo" TEXT NOT NULL,
    "creado_por" INTEGER,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bloqueos_horario_pkey" PRIMARY KEY ("id_bloqueo")
);

-- CreateIndex
CREATE INDEX "bloqueos_horario_id_cancha_fecha_programada_idx" ON "bloqueos_horario"("id_cancha", "fecha_programada");

-- CreateIndex
CREATE INDEX "reservas_id_cancha_fecha_programada_idx" ON "reservas"("id_cancha", "fecha_programada");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_actualizado_por_fkey" FOREIGN KEY ("actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_id_reserva_fkey" FOREIGN KEY ("id_reserva") REFERENCES "reservas"("id_reserva") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_verificado_por_fkey" FOREIGN KEY ("verificado_por") REFERENCES "usuarios"("id_usuario") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloqueos_horario" ADD CONSTRAINT "bloqueos_horario_id_cancha_fkey" FOREIGN KEY ("id_cancha") REFERENCES "canchas"("id_cancha") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloqueos_horario" ADD CONSTRAINT "bloqueos_horario_creado_por_fkey" FOREIGN KEY ("creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE SET NULL ON UPDATE CASCADE;
