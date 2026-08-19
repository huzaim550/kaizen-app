import { StyleSheet, Dimensions } from "react-native";
import Colors from "../constants/Colors";

const { width, height } = Dimensions.get('window');
const CARD_WIDTH = width * 0.4;
const CAROUSEL_HEIGHT = width * 0.6;
const CONTENT_PADDING = 16;
const HERO_HEIGHT = height * 0.58;

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  scrollContent: {
    paddingVertical: 16,
    paddingBottom: 100, // Extra padding at bottom for better scrolling experience
    paddingTop: 0, // Remove top padding to allow carousel to go to the edge
  },
  carouselContainer: {
    height: 250,
    width: width,
    marginBottom: 24,
    marginTop: 0, // Ensure no margin at the top
  },
  carouselLoadingContainer: {
    height: 250,
    width: width,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.dark.background,
  },
  carouselItem: {
    width: width,
    height: 230,
    position: 'relative',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  carouselImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: width,
    height: 230,
  },
  carouselGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '70%',
    zIndex: 1,
  },
  carouselContent: {
    padding: 16,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 2,
  },
  carouselTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.dark.text,
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  carouselInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  carouselGenre: {
    fontSize: 14,
    color: Colors.dark.secondaryText,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  carouselDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.dark.secondaryText,
    marginHorizontal: 6,
  },
  carouselRating: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  carouselRatingText: {
    marginLeft: 4,
    fontSize: 14,
    color: Colors.dark.text,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  paginationDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    zIndex: 3, // Ensure it's above the gradient
  },
  carouselActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 10,
  },
  bookmarkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22, 22, 34, 0.5)',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 20, // Increased radius for a more circular look
  },
  bookmarkText: {
    color: Colors.dark.text,
    fontSize: 12,
    marginLeft: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    margin: 4,
  },
  activeDot: {
    backgroundColor: Colors.dark.buttonBackground,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  placeholderText: {
    color: Colors.dark.secondaryText,
    fontSize: 14,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: CONTENT_PADDING,
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: Colors.dark.text,
  },
  sectionTag: {
    marginLeft: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(194, 59, 34, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(194, 59, 34, 0.32)',
  },
  sectionTagText: {
    color: Colors.dark.buttonBackground,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  moreButtonText: {
    fontSize: 14,
    color: Colors.dark.buttonBackground,
  },
  scrollContainer: {
    flexDirection: 'row',
  },
  scrollContentContainer: {
    paddingLeft: 16,
    paddingRight: 8,
  },
  card: {
    width: 140,
    marginRight: 12,
  },
  lastCard: {
    marginRight: 16, // Add more margin to the last card
  },
  posterPlaceholder: {
    width: '100%',
    height: 200,
    backgroundColor: Colors.dark.background,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  posterImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.dark.text,
  },
  watchlistIcon: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(22, 22, 34, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  loadingTitle: {
    height: 14,
    backgroundColor: Colors.dark.background,
    width: '70%',
    borderRadius: 4,
    marginTop: 8,
  },
  errorContainer: {
    width: width - 32,
    height: 200,
    backgroundColor: Colors.dark.background,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: Colors.dark.secondaryText,
    textAlign: 'center',
    padding: 16,
  },

  // ── Netflix-style home layout ──────────────────────────────────────────

  // Vertical page: no top padding so the hero bleeds to the top edge.
  heroScrollContent: {
    paddingTop: 0,
    paddingBottom: 100,
  },

  // 1. Hero / featured banner
  hero: {
    width: width,
    height: HERO_HEIGHT,
    justifyContent: 'flex-end',
    backgroundColor: Colors.dark.background,
    marginBottom: 8,
  },
  heroPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.dark.secondaryBackground,
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '75%',
  },
  heroContent: {
    paddingHorizontal: CONTENT_PADDING,
    paddingBottom: 20,
    alignItems: 'center',
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.dark.text,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  heroMeta: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.dark.text,
    opacity: 0.85,
    marginTop: 10,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  heroButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
    gap: 12,
  },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 26,
    borderRadius: 6,
    gap: 6,
  },
  playButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
  },
  myListButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(109, 109, 122, 0.55)',
    paddingVertical: 11,
    paddingHorizontal: 22,
    borderRadius: 6,
    gap: 6,
  },
  myListButtonText: {
    color: Colors.dark.text,
    fontSize: 16,
    fontWeight: '700',
  },

  // 2–7. Poster rows
  row: {
    marginTop: 20,
  },
  rowHeader: {
    paddingHorizontal: CONTENT_PADDING,
    marginBottom: 12,
  },
  rowTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: Colors.dark.text,
  },
  rowContent: {
    paddingLeft: CONTENT_PADDING,
    paddingRight: 8,
  },

  // Portrait poster card
  posterCard: {
    width: 120,
    marginRight: 12,
  },
  posterThumb: {
    width: '100%',
    height: 172,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: Colors.dark.secondaryBackground,
    marginBottom: 6,
  },
  posterFallback: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.dark.secondaryBackground,
  },
  posterSkeleton: {
    backgroundColor: Colors.dark.secondaryBackground,
    opacity: 0.6,
  },
  posterOverlayIcon: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(22, 22, 34, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  posterCardTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.dark.text,
  },

  // Landscape card (Continue Watching)
  landscapeCard: {
    width: 220,
    marginRight: 12,
  },
  landscapeThumb: {
    width: '100%',
    height: 124,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: Colors.dark.secondaryBackground,
    marginBottom: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  landscapeImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  landscapePlayBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  landscapeTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.dark.text,
  },

  // Resume progress bar (shared by poster + landscape cards)
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  progressFill: {
    height: 3,
    backgroundColor: Colors.dark.buttonBackground,
  },
});