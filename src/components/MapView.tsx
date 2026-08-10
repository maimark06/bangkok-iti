// Placeholder — Leaflet + OSM arrives in step 5. The container contract is
// already final: one instance, kept alive, `visible` toggles CSS only.
export default function MapView({ visible }: { visible: boolean }) {
  void visible;
  return (
    <div className="flex h-full items-center justify-center bg-gray-200 text-sm text-gray-500">
      Map coming in step 5
    </div>
  );
}
