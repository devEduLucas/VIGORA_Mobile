export function firstName(fullName?: string | null): string {
  return fullName?.trim().split(/\s+/)[0] || "atleta";
}

export function formatDate(dateValue?: string | null): string {
  if (!dateValue) return "—";
  const parts = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function formatDateLong(dateValue?: string | null): string {
  const date = dateValue ? new Date(dateValue) : new Date();
  return date.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function todayLocalDate(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function numberOrZero(value?: number | null): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const minutes = Math.round(seconds / 60);
  return minutes >= 60
    ? String(Math.floor(minutes / 60)) + "h " + String(minutes % 60) + "min"
    : String(minutes) + " min";
}

export function formatMealType(type: string): string {
  const labels: Record<string, string> = {
    CAFE_MANHA: "Café da manhã",
    LANCHE_MANHA: "Lanche da manhã",
    ALMOCO: "Almoço",
    LANCHE_TARDE: "Lanche da tarde",
    JANTAR: "Jantar",
    CEIA: "Ceia",
    OUTRA: "Outra refeição",
  };
  return labels[type] || type;
}

export function formatActivityLevel(value?: string | null): string {
  const labels: Record<string, string> = {
    SEDENTARIO: "Sedentário",
    LEVE: "Leve",
    MODERADO: "Moderado",
    ALTO: "Alto",
    MUITO_ALTO: "Muito alto",
  };
  return value ? labels[value] || value : "Não informado";
}
