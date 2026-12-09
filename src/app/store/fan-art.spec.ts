import { birdCards } from './card-data'
import HummingbirdCards from '../../assets/data/hummingbirds.json'
import { BeakDirection, BirdCard } from './app.interfaces'
import { beakDirectionIcons, fanArtBeakDiffers, hasFanArtCard } from './fan-art'

const birds = birdCards as unknown as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

describe('Fan Art Pack', () => {
  it('has a card for 255 birds', () => {
    expect(birds.filter(hasFanArtCard).length).toBe(255)
  })

  it('has none for the hummingbirds', () => {
    expect((HummingbirdCards as unknown as BirdCard[]).filter(hasFanArtCard).length).toBe(0)
  })

  it('gives every one of its cards a flavour text and a beak direction', () => {
    birds.filter(hasFanArtCard).forEach(card => {
      expect(card['Fan Art flavor text']).toBeTruthy()
      expect(card['Fan art beak direction']).toBeTruthy()
    })
  })

  // 40 birds have a different code in the two columns; the 40th is the Great Crested Grebe, below.
  it('turns the beak another way on 39 birds', () => {
    expect(birds.filter(fanArtBeakDiffers).length).toBe(39)
  })

  it("knows Abbott's Booby faces left on its regular card and right on its Fan Art card", () => {
    const booby = byName('Abbott\'s Booby')

    expect(booby['Beak direction']).toBe(BeakDirection.Left)
    expect(booby['Fan art beak direction']).toBe(BeakDirection.Right)
    expect(fanArtBeakDiffers(booby)).toBe(true)
  })

  it('does not count LL against L, which score the same', () => {
    const grebe = byName('Great Crested Grebe')

    expect(grebe['Beak direction']).toBe(BeakDirection.LeftLeft)
    expect(grebe['Fan art beak direction']).toBe(BeakDirection.Left)
    expect(fanArtBeakDiffers(grebe)).toBe(false)
  })

  it('counts a change to or from facing neither way', () => {
    expect(fanArtBeakDiffers(byName('Emu'))).toBe(true)
    expect(byName('Emu')['Fan art beak direction']).toBe(BeakDirection.Neither)
  })

  it('reports no difference for a bird without a Fan Art card', () => {
    const plain = birds.find(card => !hasFanArtCard(card))

    expect(fanArtBeakDiffers(plain)).toBe(false)
  })

  it('draws a beak direction as the icons the cards use', () => {
    expect(beakDirectionIcons(BeakDirection.Left)).toBe('[beak_pointing_left]')
    expect(beakDirectionIcons(BeakDirection.LeftLeft)).toBe('[beak_pointing_left]')
    expect(beakDirectionIcons(BeakDirection.Right)).toBe('[beak_pointing_right]')
    expect(beakDirectionIcons(BeakDirection.LeftRight)).toBe('[beak_pointing_left][beak_pointing_right]')
    expect(beakDirectionIcons(BeakDirection.Neither)).toBe('')
  })
})
