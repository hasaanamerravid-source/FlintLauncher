import chase from "../assets/images/news-chase.jpg";
import live from "../assets/images/news-live.jpg";
import dungeons2 from "../assets/images/news-dungeons2.jpg";
import movie from "../assets/images/news-movie.jpg";
import legends from "../assets/images/news-legends.jpg";

export interface NewsArticle {
  id: string;
  title: string;
  teaser: string;
  image: string;
  url: string;
  body: string[];
}

export const NEWS_ARTICLES: NewsArticle[] = [
  {
    id: "chase-the-skies",
    title: "Chase the Skies",
    teaser: "Happy ghasts, player locators, and a sky full of new adventures.",
    image: chase,
    url: "https://www.minecraft.net/en-us/news",
    body: [
      "Take to the skies and explore the Overworld from a brand-new perspective. Chase the Skies brings fresh ways to travel, build, and share the world with friends.",
      "This page is a local snapshot included with the launcher. Visit minecraft.net for the full announcement and the latest news from Mojang Studios.",
    ],
  },
  {
    id: "minecraft-live",
    title: "Minecraft LIVE",
    teaser: "A look at the moments, mobs, and reveals from Minecraft LIVE.",
    image: live,
    url: "https://www.minecraft.net/en-us/news",
    body: [
      "Minecraft LIVE is where the community gets its first look at what is coming next to the game. Catch the reveals, deep dives, and community spotlights.",
      "Visit minecraft.net to watch the latest show and read the announcements.",
    ],
  },
  {
    id: "dungeons-2",
    title: "Minecraft Dungeons II",
    teaser: "The next adventure in the Dungeons universe is waiting.",
    image: dungeons2,
    url: "https://www.minecraft.net/en-us/news",
    body: [
      "Gather your party, pick your gear, and dive into a new dungeon-crawling adventure set in the Minecraft universe.",
      "Minecraft Dungeons II is a separate game from Java Edition. This launcher only installs and launches Minecraft: Java Edition.",
    ],
  },
  {
    id: "a-minecraft-movie",
    title: "A Minecraft Movie",
    teaser: "Step behind the scenes of the movie and its in-game DLC.",
    image: movie,
    url: "https://www.minecraft.net/en-us/news",
    body: [
      "The world of Minecraft arrives on the big screen. Explore the movie-inspired content and the stories behind it.",
      "Visit minecraft.net for trailers, articles, and downloadable content details.",
    ],
  },
  {
    id: "legends",
    title: "Minecraft Legends",
    teaser: "Rally your allies and defend the Overworld.",
    image: legends,
    url: "https://www.minecraft.net/en-us/news",
    body: [
      "Minecraft Legends is an action-strategy game where you lead allies against the piglin invasion.",
      "It is a standalone game and is not installed by this launcher.",
    ],
  },
];
