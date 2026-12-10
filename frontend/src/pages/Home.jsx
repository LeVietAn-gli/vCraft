import { t, localize, useLanguage } from '../i18n/index.js'
import { ArrowUpRight, MapPin } from 'lucide-react'
import { useResource } from '../api/useResource.js'
import { Button, CardGrid, Gallery, Resource } from '../components/UI.jsx'
import { communityPath, NewsGrid } from './CommunityNews.jsx'
import styles from './Home.module.css'

const gallery = [
  {
    id: 'vuot',
    altText: t('hero.shapingClayOnAPotterSWheel'),
    thumbUrl: '/images/tho-gom-720.webp',
    imageUrl: '/images/tho-gom.webp',
  },
  {
    id: 've',
    altText: t('hero.paintingCobaltBluePatterns'),
    thumbUrl: '/images/ve-men-lam-720.webp',
    imageUrl: '/images/ve-men-lam.webp',
  },
  {
    id: 'gom',
    altText: t('hero.blueAndWhiteVaseAndCups'),
    thumbUrl: '/images/gom-men-lam-720.webp',
    imageUrl: '/images/gom-men-lam.webp',
  },
]

export function ExhibitionHome({ featured, studios, news, map, wholesale }) {
  useLanguage()
  return (
    <>
      <section className={styles.hero} aria-labelledby="exhibition-title">
        <img
          src="/images/tho-gom.webp"
          srcSet="/images/tho-gom-720.webp 720w, /images/tho-gom.webp 1440w"
          sizes="100vw"
          width="1440"
          height="960"
          fetchPriority="high"
          alt={t('hero.artisanShapingAVaseOnAPotterSWheel')}
        />
        <div className={styles.heroCopy}>
          <p>{t('hero.bTTrNgDigitalExhibition')}</p>
          <h1 id="exhibition-title">
            {' '}
            {t('hero.vietnameseCraftsmanship')} <br /> {t('hero.sharedWithTheWorld')}{' '}
          </h1>
          <div className="actions">
            <Button to="/kham-pha">
              {' '}
              {t('hero.exploreProducts')} <ArrowUpRight size={17} aria-hidden="true" />
            </Button>
            <Button to="/lang-nghe" variant="secondary">
              <MapPin size={17} aria-hidden="true" /> {t('hero.viewTheVillageMap')}{' '}
            </Button>
          </div>
        </div>
      </section>
      <p className={styles.credit}>{t('hero.illustrationsGeneratedWithOpenaiImagegen')}</p>
      <div className="container section">
        <section className={styles.story} aria-labelledby="story-title">
          <img
            src="/images/ve-men-lam-720.webp"
            alt={t('hero.brushPaintingBluePatternsOnACeramicBowl')}
            loading="lazy"
            width="720"
            height="480"
          />
          <div>
            <h2 id="story-title">{t('hero.fromClayToGlaze')}</h2>
            <p> {t('hero.clayIsShapedOnAWheelDriedPaintedAnd')} </p>
          </div>
        </section>
        <section className={styles.section}>
          <h2>{t('hero.aCloserLookAtPottery')}</h2>
          <Gallery images={gallery} />
        </section>
        {localize(featured)}
        {localize(studios)}
        {localize(map)}
        {localize(news)}
        {localize(wholesale)}
      </div>
    </>
  )
}

export default function Home() {
  useLanguage()
  const highlights = useResource('/public/home')
  return (
    <ExhibitionHome
      wholesale={
        <section className={styles.wholesaleSection}>
          <h2>{t('hero.orderFromWorkshops')}</h2>
          <Button to="/buyer/moi">{t('quotes.createAQuoteRequest')}</Button>
        </section>
      }
      news={
        <section className={styles.section}>
          <h2>{t('hero.featuredCommunityNews')}</h2>
          <Resource state={highlights}>
            {({ news }) =>
              news.length ? <NewsGrid posts={news} /> : <p>{t('hero.noFeaturedNewsYet')}</p>
            }
          </Resource>
          <div className={styles.newsAction}>
            <Button to={communityPath} variant="secondary">
              {' '}
              {t('hero.viewAllCommunityNews')}{' '}
            </Button>
          </div>
        </section>
      }
      featured={
        <section className={styles.section}>
          <h2>{t('hero.featuredProducts')}</h2>
          <Resource state={highlights}>
            {({ products }) => <CardGrid type="product" entries={products} />}
          </Resource>
        </section>
      }
      studios={
        <section className={styles.section}>
          <h2>{t('hero.meetTheArtisans')}</h2>
          <Resource state={highlights}>
            {({ workshops }) => <CardGrid type="workshop" entries={workshops} />}
          </Resource>
        </section>
      }
      map={
        <section className={styles.section}>
          <h2>{t('hero.visitAWorkshop')}</h2>
          <Button to="/lang-nghe" variant="secondary">
            {' '}
            {t('hero.viewLocationsAndVisitingHours')}{' '}
          </Button>
        </section>
      }
    />
  )
}
