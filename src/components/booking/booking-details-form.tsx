"use client";

import type { ReactNode } from "react";
import { TextField } from "@/components/ui/field";

interface BookingDetailsFormProps {
  name: string;
  phone: string;
  onName: (value: string) => void;
  onPhone: (value: string) => void;
}

export function BookingDetailsForm({
  name,
  phone,
  onName,
  onPhone,
}: BookingDetailsFormProps): ReactNode {
  return (
    <div className="space-y-4">
      <TextField
        label="Seu nome"
        name="name"
        autoComplete="name"
        placeholder="Como devemos te chamar"
        value={name}
        onChange={(event) => onName(event.target.value)}
        required
      />
      <TextField
        label="WhatsApp"
        name="tel"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="(11) 99999-9999"
        value={phone}
        onChange={(event) => onPhone(event.target.value)}
        required
      />
    </div>
  );
}
