-- MediTrace dashboard enhancement migration
-- Run this ONCE in MySQL Workbench after the existing upgrade_web.sql.
-- Adds the source field so staff can distinguish phone bookings from walk-ins.
ALTER TABLE appointment
    ADD COLUMN booking_source ENUM('Call','Walk-in','Online') NOT NULL DEFAULT 'Call'
    AFTER diagnosis;
