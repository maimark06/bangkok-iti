import PlacesView from './PlacesView';
import PlanView from './PlanView';
import MapView from './MapView';
import PlaceSheet from './PlaceSheet';
import { UpdateToast } from './PwaBits';
import { useMediaQuery } from '../state/useMediaQuery';
import { useUI } from '../state/ui';
import type { Tab } from '../state/ui';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'plan', label: 'Plan', icon: '▤' },
  { id: 'places', label: 'Places', icon: '☰' },
  { id: 'map', label: 'Map', icon: '◎' },
];

export default function Shell() {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const { tab, setTab } = useUI();
  // The Map tab doesn't exist on desktop — the map is the permanent right pane.
  const effTab = isDesktop && tab === 'map' ? 'places' : tab;
  const mapVisible = isDesktop || effTab === 'map';

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-gray-50 text-gray-900"
      // index.html sets viewport-fit=cover so the app fills the screen; these
      // insets are what keep content out from under the notch and home bar.
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <div className="relative flex-1 overflow-hidden">
        {/* Content pane: Plan + Places stay mounted so scroll/search survive tab switches */}
        <div
          className={
            isDesktop
              ? 'absolute inset-y-0 left-0 flex w-[420px] flex-col border-r border-gray-200 bg-gray-50'
              : `absolute inset-0 flex flex-col bg-gray-50 ${effTab === 'map' ? 'invisible' : ''}`
          }
        >
          {isDesktop && (
            <div className="flex shrink-0 border-b border-gray-200 bg-white">
              {TABS.filter((t) => t.id !== 'map').map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-current={effTab === t.id ? 'page' : undefined}
                  onClick={() => setTab(t.id)}
                  className={`h-11 flex-1 text-sm font-semibold ${
                    effTab === t.id ? 'border-b-2 border-gray-900 text-gray-900' : 'text-gray-500'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <div className={`flex-1 overflow-y-auto overscroll-contain ${effTab === 'plan' ? '' : 'hidden'}`}>
            <PlanView />
          </div>
          <div className={`flex-1 overflow-y-auto overscroll-contain ${effTab === 'places' ? '' : 'hidden'}`}>
            <PlacesView />
          </div>
        </div>

        {/* Map pane: one instance, alive forever; only its container moves */}
        <div
          className={
            isDesktop
              ? 'absolute inset-y-0 left-[420px] right-0'
              : `absolute inset-0 ${mapVisible ? '' : 'invisible'}`
          }
        >
          <MapView visible={mapVisible} />
        </div>

        <PlaceSheet isDesktop={isDesktop} />
        <UpdateToast />
      </div>

      {!isDesktop && (
        <nav
          className="flex shrink-0 border-t border-gray-200 bg-white"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={effTab === t.id ? 'page' : undefined}
              onClick={() => setTab(t.id)}
              className={`flex h-14 flex-1 flex-col items-center justify-center gap-0.5 ${
                effTab === t.id ? 'text-gray-900' : 'text-gray-500'
              }`}
            >
              <span aria-hidden className="text-lg leading-none">
                {t.icon}
              </span>
              <span className="text-[11px] font-semibold">{t.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
