export const DELIVERY_ORIGIN = { latitude: 41.064929499779254, longitude: 14.36849096600742 };
export const MAX_DELIVERY_DISTANCE_METERS = 8_500;

export type DeliveryTariff = {
  fee: number;
  carDistanceMeters: number;
  bikeDistanceMeters: number | null;
  vehicle: "bici elettrica" | "auto";
};

export function calculateDeliveryTariff(carDistanceMeters: number, bikeDistanceMeters: number | null): DeliveryTariff | null {
  if (!Number.isFinite(carDistanceMeters) || carDistanceMeters <= 0 || carDistanceMeters > MAX_DELIVERY_DISTANCE_METERS) return null;
  if (bikeDistanceMeters !== null && Number.isFinite(bikeDistanceMeters) && bikeDistanceMeters > 0 && bikeDistanceMeters <= 1_500) {
    return { fee: 1, carDistanceMeters, bikeDistanceMeters, vehicle: "bici elettrica" };
  }
  if (carDistanceMeters <= 3_500) return { fee: 1.5, carDistanceMeters, bikeDistanceMeters, vehicle: "auto" };
  if (carDistanceMeters <= 5_500) return { fee: 2, carDistanceMeters, bikeDistanceMeters, vehicle: "auto" };
  return { fee: 2.5, carDistanceMeters, bikeDistanceMeters, vehicle: "auto" };
}

export function formatRouteDistance(meters: number): string {
  return `${(meters / 1000).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}
