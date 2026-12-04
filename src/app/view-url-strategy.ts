import { Injectable } from '@angular/core'
import { UrlHandlingStrategy, UrlTree } from '@angular/router'
import { VIEW_PARAMS } from './store/view-address'

/**
 * Tells the router that the view's parameters are not part of its address. A card is `/card/<id>`
 * whatever the list behind it is filtered to, so the router compares, stores and writes addresses
 * without them: a link to the card that is already open is still "the same address" and adds no
 * history entry, and every address the router itself writes is free of the view.
 * ViewAddressService puts the view back after each navigation.
 */
@Injectable()
export class ViewUrlStrategy implements UrlHandlingStrategy {
  shouldProcessUrl(): boolean {
    return true
  }

  extract(url: UrlTree): UrlTree {
    const own = Object.keys(url.queryParams).filter(name => !VIEW_PARAMS.includes(name))
    if (own.length === Object.keys(url.queryParams).length)
      return url
    return new UrlTree(url.root, Object.fromEntries(own.map(name => [name, url.queryParams[name]])), url.fragment)
  }

  merge(newUrlPart: UrlTree): UrlTree {
    return newUrlPart
  }
}
