import type { NewsArticle } from "../data/news";
import { ArrowRight } from "./Icons";

interface NewsCardProps {
  article: NewsArticle;
  onOpen: (article: NewsArticle) => void;
}

function NewsCard(props: NewsCardProps) {
  return (
    <article
      class="news-card"
      role="button"
      tabindex="0"
      onClick={() => props.onOpen(props.article)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          props.onOpen(props.article);
        }
      }}
    >
      <div class="news-card-cover">
        <img src={props.article.image} alt="" loading="lazy" />
      </div>
      <div class="news-card-body">
        <h3 class="news-card-title">{props.article.title}</h3>
        <p class="news-card-teaser">{props.article.teaser}</p>
        <span class="news-card-cta">
          READ MORE
          <ArrowRight size={12} />
        </span>
      </div>
    </article>
  );
}

export default NewsCard;
