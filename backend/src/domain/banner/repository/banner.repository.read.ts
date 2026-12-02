import type { Banner, BannerResumo } from "../entity/banner.entity";

export interface IBannerRepositoryRead {
  findById(id: string): Promise<Banner | null>;
  /** Todos os banners, ordenados por `ordem` crescente. */
  list(): Promise<Banner[]>;
  /** Todos os banners sem o conteúdo das imagens, ordenados por `ordem` crescente. */
  listResumo(): Promise<BannerResumo[]>;
}
