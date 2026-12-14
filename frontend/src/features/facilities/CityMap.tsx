import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet.markercluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import type { Facility } from "@accessplus/shared";
import { pointOf, statusOf } from "./queries";
export type View = { lat: number; lng: number; zoom: number };
export const chennai: View = { lat: 13.066, lng: 80.26, zoom: 13 };
export type Extent = View & { bbox: string };
const symbols = {
  verified: "✓",
  partial: "−",
  blocked: "×",
  unknown: "?",
  disputed: "↔",
  stale: "◷",
};
type Options = {
  places: Facility[];
  view: View;
  selected?: string;
  onSelect?: (item: Facility) => void;
  onMove?: (extent: Extent) => void;
  near?: number;
  compact?: boolean;
};
export function CityMap({
  places,
  view,
  selected,
  onSelect,
  onMove,
  near,
  compact,
}: Options) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [failure, setFailure] = useState(false);
  const { lat, lng, zoom } = view;
  useEffect(() => {
    const node = element.current!;
    const instance = L.map(node, {
      attributionControl: false,
      zoomControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
      scrollWheelZoom: !compact,
      minZoom: 4,
      maxZoom: 19,
      maxBounds: [
        [-85, -180],
        [85, 180],
      ],
      maxBoundsViscosity: 1,
    });
    map.current = instance;
    L.control.zoom({ position: "topright" }).addTo(instance);
    L.control.attribution({ prefix: false }).addTo(instance);
    const tiles = L.tileLayer(
      import.meta.env.VITE_TILE_URL ||
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        noWrap: true,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      },
    );
    let misses = 0;
    tiles
      .on("loading", () => {
        misses = 0;
      })
      .on("tileerror", () => {
        misses++;
      })
      .on("load", () => setFailure(misses > 0))
      .addTo(instance);
    function changed() {
      const center = instance.getCenter();
      const b = instance.getBounds();
      const bbox = [
        Math.max(-180, b.getWest()),
        b.getSouth(),
        Math.min(180, b.getEast()),
        b.getNorth(),
      ]
        .map((n) => n.toFixed(7))
        .join(",");
      onMove?.({
        lat: center.lat,
        lng: center.lng,
        zoom: instance.getZoom(),
        bbox,
      });
    }
    instance.on("moveend", changed);
    const resize = new ResizeObserver(() =>
      instance.invalidateSize({ pan: false }),
    );
    resize.observe(node);
    return () => {
      resize.disconnect();
      instance.off("moveend", changed);
      instance.remove();
      map.current = null;
    };
  }, [onMove, compact]);
  useEffect(() => {
    const instance = map.current!;
    instance.setView([lat, lng], zoom, { animate: false });
    if (!near) return;
    const circle = L.circle([lat, lng], {
      radius: near,
      color: "#17643e",
      weight: 2,
      fillOpacity: 0.06,
    }).addTo(instance);
    const dot = L.circleMarker([lat, lng], {
      radius: 7,
      color: "white",
      fillColor: "#122019",
      fillOpacity: 1,
    }).addTo(instance);
    instance.fitBounds(circle.getBounds(), { padding: [8, 8], animate: false });
    return () => {
      circle.remove();
      dot.remove();
    };
  }, [lat, lng, zoom, near, compact, onMove]);
  useEffect(() => {
    const instance = map.current!;
    const group = L.markerClusterGroup({
      animate: false,
      showCoverageOnHover: false,
      maxClusterRadius: 45,
      iconCreateFunction: (c) =>
        L.divIcon({
          className: "place-cluster",
          html: String(c.getChildCount()),
          iconSize: [44, 44],
        }),
    });
    const markers = places.map((item) => {
      const label =
        item.name + " — " + statusOf(item).title + (item.demo ? " (demo)" : "");
      const marker = L.marker(pointOf(item), {
        interactive: !!onSelect,
        keyboard: !!onSelect,
        title: label,
        alt: label,
        icon: L.divIcon({
          className:
            "place-pin " +
            item.status +
            (item.id === selected ? " chosen" : ""),
          html: "<span>" + symbols[item.status] + "</span>",
          iconSize: [40, 44],
          iconAnchor: [20, 42],
        }),
      });
      marker.on("add", () => {
        const el = marker.getElement();
        el?.setAttribute("aria-label", label);
        if (onSelect && el)
          el.onkeydown = (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              event.stopPropagation();
              onSelect(item);
            }
          };
      });
      if (onSelect) marker.on("click", () => onSelect(item));
      return marker;
    });
    group.addLayers(markers);
    instance.addLayer(group);
    const active = markers[places.findIndex((p) => p.id === selected)];
    if (active && !compact) group.zoomToShowLayer(active, () => {});
    return () => {
      instance.removeLayer(group);
    };
  }, [places, selected, onSelect, compact, onMove]);
  return (
    <div className="cartography">
      <div
        className="map-canvas"
        ref={element}
        role="region"
        aria-label="Interactive facility map"
      />
      {failure && (
        <p className="tile-error" role="status">
          Some map tiles are unavailable.
        </p>
      )}
    </div>
  );
}
