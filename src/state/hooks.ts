import { useSyncExternalStore } from 'react';
import { getAllPlaces, subscribePlaces } from '../lib/data';
import { customPlacesStore, doneStore, itineraryStore, shortlistStore } from '../lib/storage';

/** Imported places plus anything added by hand, re-rendering on change. */
export const useAllPlaces = () => useSyncExternalStore(subscribePlaces, getAllPlaces);

export const useCustomPlaces = () => useSyncExternalStore(customPlacesStore.subscribe, customPlacesStore.get);

export const useShortlist = () => useSyncExternalStore(shortlistStore.subscribe, shortlistStore.get);
export const useItinerary = () => useSyncExternalStore(itineraryStore.subscribe, itineraryStore.get);
export const useDone = () => useSyncExternalStore(doneStore.subscribe, doneStore.get);
