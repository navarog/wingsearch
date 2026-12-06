import { signal } from '@angular/core'
import { Observable } from 'rxjs'
import { CommunityArt } from './fan-art'
import { CommunityArtService } from './community-art.service'

/**
 * The players' file for specs that are not about fetching it: `players` is what a page that waits
 * is answered with, and what the part knows from then on. The real service asks for the file.
 */
export const fakeCommunityArt = (players: Observable<CommunityArt | null>): Pick<CommunityArtService, 'art' | 'answer'> => {
  const known = signal<CommunityArt | null | undefined>(undefined)
  players.subscribe(file => known.set(file))
  return { art: () => players, answer: known.asReadonly() }
}
