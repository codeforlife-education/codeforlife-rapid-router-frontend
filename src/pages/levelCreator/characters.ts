/** The characters a custom level can have. */

import deeImage from "../../images/characters/front_view/Dee.svg"
import electricVanImage from "../../images/characters/front_view/Electric_van.svg"
import kirstyImage from "../../images/characters/front_view/Kirsty.svg"
import nigelImage from "../../images/characters/front_view/Nigel.svg"
import philImage from "../../images/characters/front_view/Phil.svg"
import vanImage from "../../images/characters/front_view/Van.svg"
import wesImage from "../../images/characters/front_view/Wes.svg"

type CharacterOption = { value: string; name: string; image: string }

export const CHARACTER_OPTIONS = [
  { value: "van", name: "Van", image: vanImage },
  { value: "dee", name: "Dee", image: deeImage },
  { value: "electric_van", name: "Electric Van", image: electricVanImage },
  { value: "kirsty", name: "Kirsty", image: kirstyImage },
  { value: "nigel", name: "Nigel", image: nigelImage },
  { value: "phil", name: "Phil", image: philImage },
  { value: "wes", name: "Wes", image: wesImage },
] as const satisfies CharacterOption[]

export type Character = (typeof CHARACTER_OPTIONS)[number]["value"]
