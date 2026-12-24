
"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMapEvents,
} from "react-leaflet";

type Point = {
  latitude: number;
  longitude: number;
  label: string;
};

type Props = {
  positions: Point[];
  selected: {
    latitude: number;
    longitude: number;
  } | null;
  onSelect: (point: {
    latitude: number;
    longitude: number;
  }) => void;
};

function MapClick({
  onSelect,
}: {
  onSelect: Props["onSelect"];
}) {
  useMapEvents({
    click(event) {
      onSelect({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
  });

  return null;
}

export default function LocationMap({
  positions,
  selected,
  onSelect,
}: Props) {
  const [route, setRoute] = useState<[number, number][]>([]);

  const center: [number, number] = selected
    ? [selected.latitude, selected.longitude]
    : positions.length > 0
      ? [positions[0].latitude, positions[0].longitude]
      : [35.6892, 51.389];

  useEffect(() => {
    let cancelled = false;

    async function loadRoute() {
      setRoute([]);

      if (positions.length < 2) return;

      const first = positions[0];
      const second = positions[1];

      try {
        const url =
          `https://router.project-osrm.org/route/v1/driving/` +
          `${first.longitude},${first.latitude};` +
          `${second.longitude},${second.latitude}` +
          `?overview=full&geometries=geojson`;

        const response = await fetch(url);

        if (!response.ok) return;

        const result = await response.json();

        const coordinates =
          result.routes?.[0]?.geometry?.coordinates;

        if (!cancelled && Array.isArray(coordinates)) {
          setRoute(
            coordinates.map(
              ([lng, lat]: [number, number]) =>
                [lat, lng] as [number, number]
            )
          );
        }
      } catch {
        // در صورت خطای سرویس، مسیر نمایش داده نمی‌شود.
      }
    }

    loadRoute();

    return () => {
      cancelled = true;
    };
  }, [positions]);

  return (
    <MapContainer
      center={center}
      zoom={13}
      style={{
        height: "380px",
        width: "100%",
        borderRadius: "12px",
      }}
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; OpenStreetMap contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapClick onSelect={onSelect} />

      {positions.map((point, index) => (
        <Marker
          key={`${point.label}-${index}`}
          position={[
            point.latitude,
            point.longitude,
          ]}
        >
          <Popup>{point.label}</Popup>
        </Marker>
      ))}

      {selected && (
        <Marker
          position={[
            selected.latitude,
            selected.longitude,
          ]}
        >
          <Popup>محل ملاقات پیشنهادی</Popup>
        </Marker>
      )}

      {route.length > 0 && (
        <Polyline positions={route} />
      )}
    </MapContainer>
  );
}
