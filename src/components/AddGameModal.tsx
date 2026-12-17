import React, { useState, useEffect, useRef } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { searchGames, getUserCollection } from '../services/ludopediaService.ts';
import {
  DEFAULT_COLLECTION_PAGE_SIZE,
  computeTotalPages,
  getPageRange,
  getVisiblePageNumbers,
  resolvePageSize,
} from '../utils/pagination.ts';
import type { LudopediaGame, LudopediaCollectionItem } from '../types/index.ts';
import {
  X,
  Search,
  BookOpen,
  Users,
  Clock,
  Star,
  Plus,
  Check,
  Loader2,
  ExternalLink,
  Sparkles,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
}

export const AddGameModal: React.FC<Props> = ({ isOpen, onClose, sessionId }) => {
  const { addGameToSession, candidateGames, ludopediaConfig, isConnectingLudopedia, connectLudopedia } = useSessions();
  const [activeTab, setActiveTab] = useState<'busca' | 'colecao'>('busca');

  // Search tab states
  const [searchQuery, setSearchQuery] = useState('');
  const [playerFilter, setPlayerFilter] = useState<string>('all');
  const [searchResults, setSearchResults] = useState<LudopediaGame[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Collection tab states
  const [collectionList, setCollectionList] = useState<LudopediaCollectionItem[]>([]);
  const [collectionTotal, setCollectionTotal] = useState(0);
  const [collectionPage, setCollectionPage] = useState(1);
  const [collectionPageSize, setCollectionPageSize] = useState(DEFAULT_COLLECTION_PAGE_SIZE);
  const [isLoadingCollection, setIsLoadingCollection] = useState(false);
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [collectionFilter, setCollectionFilter] = useState<'colecao' | 'favoritos' | 'lista_desejos'>('colecao');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const [addedGameIds, setAddedGameIds] = useState<Set<number>>(new Set());

  // Existing added game ids
  const existingGameIds = new Set(candidateGames.map(g => g.id_jogo));

  // Perform search against real Ludopedia API
  useEffect(() => {
    if (!isOpen || activeTab !== 'busca') return;

    if (!ludopediaConfig.isConnected) {
      setSearchError('Conecte sua conta da Ludopedia para realizar buscas reais.');
      setSearchResults([]);
      return;
    }

    setSearchError(null);
    const timer = setTimeout(async () => {
      try {
        setIsSearching(true);
        const res = await searchGames(searchQuery.trim());
        setSearchResults(res.jogos || []);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : String(err));
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery, isOpen, activeTab, ludopediaConfig.isConnected]);

  // Load real collection from Ludopedia API
  useEffect(() => {
    if (!isOpen || activeTab !== 'colecao') return;

    if (!ludopediaConfig.isConnected) {
      setCollectionError('Conecte sua conta da Ludopedia para carregar sua coleção.');
      setCollectionList([]);
      setCollectionTotal(0);
      return;
    }

    let isMounted = true;
    async function loadCollection() {
      try {
        setIsLoadingCollection(true);
        setCollectionError(null);
        const res = await getUserCollection(collectionFilter, 'b', '', collectionPage);
        if (isMounted) {
          const items = res.colecao || [];
          const total = typeof res.total === 'number' ? res.total : items.length;
          setCollectionList(items);
          setCollectionTotal(total);
          setCollectionPageSize(prev => resolvePageSize(collectionPage, items.length, total, prev));
        }
      } catch (err) {
        if (isMounted) {
          setCollectionError(err instanceof Error ? err.message : String(err));
          setCollectionList([]);
          setCollectionTotal(0);
        }
      } finally {
        if (isMounted) setIsLoadingCollection(false);
      }
    }

    loadCollection();
    return () => {
      isMounted = false;
    };
  }, [isOpen, activeTab, collectionFilter, collectionPage, ludopediaConfig.isConnected]);

  if (!isOpen) return null;

  const handleAddGame = async (game: LudopediaGame, source: 'busca' | 'colecao') => {
    await addGameToSession(sessionId, game, source);
    setAddedGameIds(prev => new Set(prev).add(game.id_jogo));
  };

  const handleAddFromCollection = async (item: LudopediaCollectionItem) => {
    const mappedGame: LudopediaGame = {
      id_jogo: item.id_jogo,
      nm_jogo: item.nm_jogo,
      thumb: item.thumb,
      link: item.link,
      qt_jogadores_min: 2,
      qt_jogadores_max: 5,
      vl_tempo_jogo: 60,
      vl_nota: item.vl_nota,
    };
    await addGameToSession(sessionId, mappedGame, 'colecao');
    setAddedGameIds(prev => new Set(prev).add(item.id_jogo));
  };

  const filteredSearchResults = searchResults.filter(game => {
    if (playerFilter === 'all') return true;
    const count = parseInt(playerFilter, 10);
    return count >= (game.qt_jogadores_min || 1) && count <= (game.qt_jogadores_max || 99);
  });

  const collectionTotalPages = computeTotalPages(
    collectionTotal,
    collectionList.length,
    collectionPage,
    collectionPageSize,
  );
  const showCollectionPagination = collectionTotalPages > 1 || collectionPage > 1;
  const collectionRange = getPageRange(
    collectionPage,
    collectionList.length,
    collectionTotal,
    collectionPageSize,
  );
  const visibleCollectionPages = getVisiblePageNumbers(collectionPage, collectionTotalPages);

  const handleCollectionFilterChange = (filter: 'colecao' | 'favoritos' | 'lista_desejos') => {
    setCollectionFilter(filter);
    setCollectionPage(1);
    setCollectionPageSize(DEFAULT_COLLECTION_PAGE_SIZE);
  };

  const handleCollectionPageChange = (nextPage: number) => {
    const bounded = Math.min(Math.max(1, nextPage), collectionTotalPages);
    if (bounded === collectionPage) return;
    setCollectionPage(bounded);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl text-zinc-100 overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/90">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" /> Adicionar Jogos à Sessão
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-zinc-800 px-5 pt-3 gap-2 bg-zinc-950/40">
          <button
            onClick={() => setActiveTab('busca')}
            className={`flex items-center gap-2 pb-3 px-3 font-semibold text-sm border-b-2 transition ${
              activeTab === 'busca'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Search className="w-4 h-4" /> Busca Geral na Ludopedia
          </button>
          <button
            onClick={() => setActiveTab('colecao')}
            className={`flex items-center gap-2 pb-3 px-3 font-semibold text-sm border-b-2 transition ${
              activeTab === 'colecao'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <BookOpen className="w-4 h-4" /> Minha Coleção na Ludopedia
          </button>
        </div>

        {/* Tab Content */}
        <div ref={scrollContainerRef} className="p-5 overflow-y-auto flex-1">
          {/* Missing Keys Notice */}
          {!ludopediaConfig.isConnected && (
            <div className="p-4 mb-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-300">
                <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
                <span>
                  Conecte sua conta da Ludopedia para buscar jogos e coleções reais diretamente na API.
                </span>
              </div>
              <button
                type="button"
                disabled={isConnectingLudopedia}
                onClick={() => {
                  void connectLudopedia();
                }}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-bold rounded-xl transition flex-shrink-0 flex items-center gap-1.5 shadow"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {isConnectingLudopedia ? 'Conectando...' : 'Conectar Ludopedia'}
              </button>
            </div>
          )}

          {activeTab === 'busca' ? (
            <div className="space-y-4">
              {/* Search Bar */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-3 w-4 h-4 text-zinc-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Pesquise pelo título na Ludopedia (ex: Catan, Azul, Terraforming Mars...)"
                    className="w-full pl-9 pr-3 py-2 bg-zinc-800/80 border border-zinc-700 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-2.5 text-xs text-zinc-400 hover:text-white"
                    >
                      Limpar
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-400 font-medium">Jogadores:</span>
                  <select
                    value={playerFilter}
                    onChange={e => setPlayerFilter(e.target.value)}
                    className="bg-zinc-800 border border-zinc-700 text-xs text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  >
                    <option value="all">Todos</option>
                    <option value="2">2 Jogadores</option>
                    <option value="3">3 Jogadores</option>
                    <option value="4">4 Jogadores</option>
                    <option value="5">5+ Jogadores</option>
                  </select>
                </div>
              </div>

              {/* Error state */}
              {searchError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-300 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                  <span>{searchError}</span>
                </div>
              )}

              {/* Results */}
              {isSearching ? (
                <div className="py-12 flex flex-col items-center justify-center text-zinc-400">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-500 mb-2" />
                  <span className="text-sm">Consultando API da Ludopedia...</span>
                </div>
              ) : filteredSearchResults.length === 0 ? (
                <div className="py-12 text-center text-zinc-400">
                  <Search className="w-10 h-10 mx-auto text-zinc-600 mb-2" />
                  <p className="text-sm">
                    {searchQuery
                      ? 'Nenhum jogo encontrado com esse termo na Ludopedia.'
                      : 'Digite o nome de um jogo para buscar em tempo real na Ludopedia.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredSearchResults.map(game => {
                    const isAdded = existingGameIds.has(game.id_jogo) || addedGameIds.has(game.id_jogo);
                    return (
                      <div
                        key={game.id_jogo}
                        className="flex gap-3 p-3 bg-zinc-800/60 hover:bg-zinc-800 border border-zinc-750 rounded-xl transition group"
                      >
                        <img
                          src={game.thumb || 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=80&h=80&fit=crop'}
                          alt={game.nm_jogo}
                          className="w-16 h-16 object-cover rounded-lg bg-zinc-900 border border-zinc-700 flex-shrink-0"
                          onError={e => {
                            (e.target as HTMLImageElement).src =
                              'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=80&h=80&fit=crop';
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1">
                            <h4 className="font-semibold text-sm text-white truncate group-hover:text-amber-400 transition">
                              {game.nm_jogo}
                            </h4>
                            {game.vl_nota && (
                              <span className="flex items-center gap-0.5 text-xs font-bold text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded">
                                <Star className="w-3 h-3 fill-amber-400" /> {game.vl_nota}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 mt-1 text-xs text-zinc-400">
                            {game.qt_jogadores_min && game.qt_jogadores_max && (
                              <span className="flex items-center gap-1">
                                <Users className="w-3.5 h-3.5 text-zinc-500" />
                                {game.qt_jogadores_min}-{game.qt_jogadores_max} jog.
                              </span>
                            )}
                            {game.vl_tempo_jogo && (
                              <span className="flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-zinc-500" />
                                {game.vl_tempo_jogo} min
                              </span>
                            )}
                            {game.rank && <span className="text-[11px] text-zinc-400">#{game.rank} Ludo</span>}
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            {game.link ? (
                              <a
                                href={game.link}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-zinc-500 hover:text-amber-400 flex items-center gap-1"
                              >
                                Ficha Ludopedia <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ) : <span />}

                            <button
                              disabled={isAdded}
                              onClick={() => handleAddGame(game, 'busca')}
                              className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg transition ${
                                isAdded
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                                  : 'bg-amber-500 hover:bg-amber-400 text-zinc-950 shadow'
                              }`}
                            >
                              {isAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" /> Adicionado
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" /> Adicionar à Votação
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Collection Filter Options */}
              <div className="flex items-center gap-2 p-1.5 bg-zinc-800/60 rounded-xl text-xs">
                <button
                  onClick={() => handleCollectionFilterChange('colecao')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    collectionFilter === 'colecao'
                      ? 'bg-amber-500 text-zinc-950 shadow'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Minha Coleção (Tenho)
                </button>
                <button
                  onClick={() => handleCollectionFilterChange('favoritos')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    collectionFilter === 'favoritos'
                      ? 'bg-amber-500 text-zinc-950 shadow'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Favoritos
                </button>
                <button
                  onClick={() => handleCollectionFilterChange('lista_desejos')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    collectionFilter === 'lista_desejos'
                      ? 'bg-amber-500 text-zinc-950 shadow'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Lista de Desejos
                </button>
              </div>

              {/* Error message */}
              {collectionError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-300 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                  <span>{collectionError}</span>
                </div>
              )}

              {/* Collection Grid */}
              {isLoadingCollection ? (
                <div className="py-12 flex flex-col items-center justify-center text-zinc-400">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-500 mb-2" />
                  <span className="text-sm">Carregando jogos da sua coleção na Ludopedia...</span>
                </div>
              ) : collectionList.length === 0 ? (
                <div className="py-12 text-center text-zinc-400">
                  <BookOpen className="w-10 h-10 mx-auto text-zinc-600 mb-2" />
                  <p className="text-sm">Nenhum jogo retornado na lista selecionada.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {collectionList.map(item => {
                    const isAdded = existingGameIds.has(item.id_jogo) || addedGameIds.has(item.id_jogo);
                    return (
                      <div
                        key={item.id_jogo}
                        className="flex gap-3 p-3 bg-zinc-800/60 hover:bg-zinc-800 border border-zinc-750 rounded-xl transition group"
                      >
                        <img
                          src={item.thumb || 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=80&h=80&fit=crop'}
                          alt={item.nm_jogo}
                          className="w-16 h-16 object-cover rounded-lg bg-zinc-900 border border-zinc-700 flex-shrink-0"
                          onError={e => {
                            (e.target as HTMLImageElement).src =
                              'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=80&h=80&fit=crop';
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1">
                            <h4 className="font-semibold text-sm text-white truncate group-hover:text-amber-400 transition">
                              {item.nm_jogo}
                            </h4>
                            {item.vl_nota && (
                              <span className="flex items-center gap-0.5 text-xs font-bold text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded">
                                <Star className="w-3 h-3 fill-amber-400" /> {item.vl_nota}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-400">
                            {item.qt_partidas !== undefined && (
                              <span>{item.qt_partidas} partidas registradas</span>
                            )}
                          </div>

                          <div className="mt-2.5 flex items-center justify-between">
                            {item.link ? (
                              <a
                                href={item.link}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-zinc-500 hover:text-amber-400 flex items-center gap-1"
                              >
                                Ludopedia <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ) : <span />}

                            <button
                              disabled={isAdded}
                              onClick={() => handleAddFromCollection(item)}
                              className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg transition ${
                                isAdded
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                                  : 'bg-amber-500 hover:bg-amber-400 text-zinc-950 shadow'
                              }`}
                            >
                              {isAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" /> Adicionado
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" /> Trazer da Coleção
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Collection Pagination (only when collection exceeds page limit) */}
              {!isLoadingCollection && !collectionError && showCollectionPagination && (
                <nav
                  aria-label="Paginação da coleção"
                  className="pt-3 mt-1 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <span className="text-xs text-zinc-400">
                    Exibindo <strong className="text-zinc-200">{collectionRange.start}–{collectionRange.end}</strong> de{' '}
                    <strong className="text-zinc-200">{collectionRange.total}</strong> jogos
                  </span>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleCollectionPageChange(collectionPage - 1)}
                      disabled={collectionPage <= 1 || isLoadingCollection}
                      aria-label="Página anterior"
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-zinc-200 border border-zinc-700 transition"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Anterior</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {visibleCollectionPages.map((token, idx) =>
                        token === 'ellipsis' ? (
                          <span key={`ellipsis-${idx}`} className="px-1.5 text-xs text-zinc-500 select-none">
                            …
                          </span>
                        ) : (
                          <button
                            key={token}
                            type="button"
                            onClick={() => handleCollectionPageChange(token)}
                            aria-current={token === collectionPage ? 'page' : undefined}
                            className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-bold transition ${
                              token === collectionPage
                                ? 'bg-amber-500 text-zinc-950 shadow'
                                : 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 border border-zinc-700/80'
                            }`}
                          >
                            {token}
                          </button>
                        ),
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCollectionPageChange(collectionPage + 1)}
                      disabled={collectionPage >= collectionTotalPages || isLoadingCollection}
                      aria-label="Próxima página"
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-zinc-200 border border-zinc-700 transition"
                    >
                      <span>Próxima</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </nav>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-950/60 flex items-center justify-between">
          <span className="text-xs text-zinc-400">
            {candidateGames.length} jogo(s) na lista desta sessão
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold rounded-xl text-sm transition"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
