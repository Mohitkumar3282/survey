/** Survey drafts kept in IndexedDB until the server has them. Photos are stored as blobs. */
import { openDB } from 'idb';

const db = () => openDB('vyapar-connect', 1, {
  upgrade(d) {
    d.createObjectStore('drafts', { keyPath: 'clientRequestId' }).createIndex('userId', 'userId');
  },
});

export const saveLocalDraft = async (draft) => (await db()).put('drafts', { ...draft, savedAt: Date.now() });
export const getLocalDraft = async (id) => (await db()).get('drafts', id);
export const listLocalDrafts = async (userId) => (await db()).getAllFromIndex('drafts', 'userId', userId);
export const deleteLocalDraft = async (id) => (await db()).delete('drafts', id);

export async function clearLocalData(userId) {
  for (const d of await listLocalDrafts(userId)) await deleteLocalDraft(d.clientRequestId);
  localStorage.removeItem('vc_user');
  localStorage.removeItem('vc_areas');
}
