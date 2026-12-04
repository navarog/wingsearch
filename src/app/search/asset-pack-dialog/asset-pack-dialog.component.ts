import { Component, inject } from '@angular/core'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { LOCAL_PACKS, LocalPack } from '../../store/local-packs'

export interface DialogData {
  // The value of a pack in the "Bird display" select. A pack that only a local build has is one
  // too, so this cannot be a list of names.
  assetPack: string
}

@Component({
  standalone: false,
  selector: 'app-asset-pack-dialog',
  templateUrl: './asset-pack-dialog.component.html',
  styleUrls: ['./asset-pack-dialog.component.scss']
})
export class AssetPackDialogComponent {
  /** A pack that only a local build has says what it is in its own words (store/local-packs.ts). */
  get localPack(): LocalPack | undefined {
    return LOCAL_PACKS.find(pack => pack.value === this.data.assetPack)
  }

  data = inject<DialogData>(MAT_DIALOG_DATA)

}
