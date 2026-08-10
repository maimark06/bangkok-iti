import { useSyncExternalStore } from 'react';
import { doneStore, itineraryStore, shortlistStore } from '../lib/storage';

export const useShortlist = () => useSyncExternalStore(shortlistStore.subscribe, shortlistStore.get);
export const useItinerary = () => useSyncExternalStore(itineraryStore.subscribe, itineraryStore.get);
export const useDone = () => useSyncExternalStore(doneStore.subscribe, doneStore.get);
