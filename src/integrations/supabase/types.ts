export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      card_tiers: {
        Row: {
          id: string;
          nome: string;
          ordem: number;
          overall_minimo: number;
          peladas_minimas: number;
        };
        Insert: {
          id?: string;
          nome: string;
          ordem: number;
          overall_minimo: number;
          peladas_minimas: number;
        };
        Update: {
          id?: string;
          nome?: string;
          ordem?: number;
          overall_minimo?: number;
          peladas_minimas?: number;
        };
        Relationships: [];
      };
      crew_members: {
        Row: {
          admin: boolean;
          crew_id: string;
          criado_em: string;
          estrelas: number | null;
          id: string;
          nome: string;
          posicao: string | null;
          removido_em: string | null;
          user_id: string | null;
        };
        Insert: {
          admin?: boolean;
          crew_id: string;
          criado_em?: string;
          estrelas?: number | null;
          id?: string;
          nome: string;
          posicao?: string | null;
          removido_em?: string | null;
          user_id?: string | null;
        };
        Update: {
          admin?: boolean;
          crew_id?: string;
          criado_em?: string;
          estrelas?: number | null;
          id?: string;
          nome?: string;
          posicao?: string | null;
          removido_em?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "crew_members_crew_id_fkey";
            columns: ["crew_id"];
            isOneToOne: false;
            referencedRelation: "crews";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crew_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      crew_invites: {
        Row: {
          crew_id: string;
          criado_em: string;
          token: string;
        };
        Insert: {
          crew_id: string;
          criado_em?: string;
          token?: string;
        };
        Update: {
          crew_id?: string;
          criado_em?: string;
          token?: string;
        };
        Relationships: [];
      };
      crews: {
        Row: {
          aceita_pedidos: boolean;
          aviso_exclusao_em: string | null;
          janela_avaliacao_horas: number;
          avaliacoes: number;
          capa_url: string | null;
          cidade: string | null;
          criado_em: string;
          dono_id: string;
          escudo_url: string | null;
          excluida_em: string | null;
          id: string;
          moeda: string | null;
          nome: string;
          nota: number | null;
        };
        Insert: {
          aceita_pedidos?: boolean;
          aviso_exclusao_em?: string | null;
          janela_avaliacao_horas?: number;
          avaliacoes?: number;
          capa_url?: string | null;
          cidade?: string | null;
          criado_em?: string;
          dono_id: string;
          escudo_url?: string | null;
          excluida_em?: string | null;
          id?: string;
          moeda?: string | null;
          nome: string;
          nota?: number | null;
        };
        Update: {
          aceita_pedidos?: boolean;
          aviso_exclusao_em?: string | null;
          janela_avaliacao_horas?: number;
          avaliacoes?: number;
          capa_url?: string | null;
          cidade?: string | null;
          criado_em?: string;
          dono_id?: string;
          escudo_url?: string | null;
          excluida_em?: string | null;
          id?: string;
          moeda?: string | null;
          nome?: string;
          nota?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "crews_dono_id_fkey";
            columns: ["dono_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      evaluations: {
        Row: {
          avaliado_id: string;
          avaliador_id: string;
          chute: number | null;
          comentario: string | null;
          como_goleiro: boolean;
          identificavel: boolean;
          elasticidade: number | null;
          jogo_pes: number | null;
          reflexo: number | null;
          reposicao: number | null;
          saida_gol: number | null;
          comportamento: number | null;
          criado_em: string;
          cruzamento: number | null;
          drible: number | null;
          controle: number | null;
          desarme: number | null;
          finalizacao: number | null;
          fisico: number | null;
          jogo_aereo: number | null;
          marcacao: number | null;
          passe: number | null;
          visao: number | null;
          posicao: string | null;
          id: string;
          match_id: string;
          nota_geral: number;
          pontualidade: number | null;
          posicionamento: number | null;
          toque: number | null;
          velocidade: number | null;
        };
        Insert: {
          avaliado_id: string;
          avaliador_id: string;
          chute?: number | null;
          comentario?: string | null;
          como_goleiro?: boolean;
          identificavel?: boolean;
          elasticidade?: number | null;
          jogo_pes?: number | null;
          reflexo?: number | null;
          reposicao?: number | null;
          saida_gol?: number | null;
          comportamento?: number | null;
          criado_em?: string;
          cruzamento?: number | null;
          drible?: number | null;
          controle?: number | null;
          desarme?: number | null;
          finalizacao?: number | null;
          fisico?: number | null;
          jogo_aereo?: number | null;
          marcacao?: number | null;
          passe?: number | null;
          visao?: number | null;
          posicao?: string | null;
          id?: string;
          match_id: string;
          nota_geral: number;
          pontualidade?: number | null;
          posicionamento?: number | null;
          toque?: number | null;
          velocidade?: number | null;
        };
        Update: {
          avaliado_id?: string;
          avaliador_id?: string;
          chute?: number | null;
          comentario?: string | null;
          como_goleiro?: boolean;
          identificavel?: boolean;
          elasticidade?: number | null;
          jogo_pes?: number | null;
          reflexo?: number | null;
          reposicao?: number | null;
          saida_gol?: number | null;
          comportamento?: number | null;
          criado_em?: string;
          cruzamento?: number | null;
          drible?: number | null;
          controle?: number | null;
          desarme?: number | null;
          finalizacao?: number | null;
          fisico?: number | null;
          jogo_aereo?: number | null;
          marcacao?: number | null;
          passe?: number | null;
          visao?: number | null;
          posicao?: string | null;
          id?: string;
          match_id?: string;
          nota_geral?: number;
          pontualidade?: number | null;
          posicionamento?: number | null;
          toque?: number | null;
          velocidade?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "evaluations_avaliado_id_fkey";
            columns: ["avaliado_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "evaluations_avaliador_id_fkey";
            columns: ["avaliador_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "evaluations_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
        ];
      };
      followers: {
        Row: {
          criado_em: string;
          id: string;
          seguido_id: string;
          seguidor_id: string;
        };
        Insert: {
          criado_em?: string;
          id?: string;
          seguido_id: string;
          seguidor_id: string;
        };
        Update: {
          criado_em?: string;
          id?: string;
          seguido_id?: string;
          seguidor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "followers_seguido_id_fkey";
            columns: ["seguido_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "followers_seguidor_id_fkey";
            columns: ["seguidor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      game_players: {
        Row: {
          game_id: string;
          member_id: string;
          time: number;
        };
        Insert: {
          game_id: string;
          member_id: string;
          time: number;
        };
        Update: {
          game_id?: string;
          member_id?: string;
          time?: number;
        };
        Relationships: [
          {
            foreignKeyName: "game_players_game_id_fkey";
            columns: ["game_id"];
            isOneToOne: false;
            referencedRelation: "games";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "game_players_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "crew_members";
            referencedColumns: ["id"];
          },
        ];
      };
      games: {
        Row: {
          duracao_seg: number;
          goleiro_a: string | null;
          goleiro_b: string | null;
          gols_a: number;
          gols_b: number;
          penaltis_a: number | null;
          penaltis_b: number | null;
          penaltis_na_artilharia: boolean;
          id: string;
          match_id: string;
          ordem: number;
          time_a: number;
          time_b: number;
          vencedor: number | null;
        };
        Insert: {
          duracao_seg?: number;
          goleiro_a?: string | null;
          goleiro_b?: string | null;
          gols_a?: number;
          gols_b?: number;
          penaltis_a?: number | null;
          penaltis_b?: number | null;
          penaltis_na_artilharia?: boolean;
          id?: string;
          match_id: string;
          ordem: number;
          time_a: number;
          time_b: number;
          vencedor?: number | null;
        };
        Update: {
          duracao_seg?: number;
          goleiro_a?: string | null;
          goleiro_b?: string | null;
          gols_a?: number;
          gols_b?: number;
          penaltis_a?: number | null;
          penaltis_b?: number | null;
          penaltis_na_artilharia?: boolean;
          id?: string;
          match_id?: string;
          ordem?: number;
          time_a?: number;
          time_b?: number;
          vencedor?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "games_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
        ];
      };
      goals: {
        Row: {
          game_id: string;
          id: string;
          member_id: string | null;
          minuto: number;
          penalti: boolean;
          tempo: number;
          time: number;
        };
        Insert: {
          game_id: string;
          id?: string;
          member_id?: string | null;
          minuto?: number;
          penalti?: boolean;
          tempo?: number;
          time: number;
        };
        Update: {
          game_id?: string;
          id?: string;
          member_id?: string | null;
          minuto?: number;
          penalti?: boolean;
          tempo?: number;
          time?: number;
        };
        Relationships: [
          {
            foreignKeyName: "goals_game_id_fkey";
            columns: ["game_id"];
            isOneToOne: false;
            referencedRelation: "games";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "goals_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "crew_members";
            referencedColumns: ["id"];
          },
        ];
      };
      match_invite_links: {
        Row: {
          ativo: boolean;
          criado_em: string;
          id: string;
          match_id: string;
          token: string;
        };
        Insert: {
          ativo?: boolean;
          criado_em?: string;
          id?: string;
          match_id: string;
          token: string;
        };
        Update: {
          ativo?: boolean;
          criado_em?: string;
          id?: string;
          match_id?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_invite_links_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
        ];
      };
      match_participants: {
        Row: {
          entrou_em: string;
          id: string;
          match_id: string;
          status: string;
          user_id: string;
        };
        Insert: {
          entrou_em?: string;
          id?: string;
          match_id: string;
          status?: string;
          user_id: string;
        };
        Update: {
          entrou_em?: string;
          id?: string;
          match_id?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_participants_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      match_players: {
        Row: {
          amarelos: number;
          assistencias: number;
          azuis: number;
          defesas: number;
          derrotas: number;
          vermelhos: number;
          empates: number;
          gols: number;
          id: string;
          jogos: number;
          match_id: string;
          member_id: string;
          ordem: number;
          time: number | null;
          vitorias: number;
        };
        Insert: {
          amarelos?: number;
          assistencias?: number;
          azuis?: number;
          defesas?: number;
          derrotas?: number;
          vermelhos?: number;
          empates?: number;
          gols?: number;
          id?: string;
          jogos?: number;
          match_id: string;
          member_id: string;
          ordem?: number;
          time?: number | null;
          vitorias?: number;
        };
        Update: {
          amarelos?: number;
          assistencias?: number;
          azuis?: number;
          defesas?: number;
          derrotas?: number;
          vermelhos?: number;
          empates?: number;
          gols?: number;
          id?: string;
          jogos?: number;
          match_id?: string;
          member_id?: string;
          ordem?: number;
          time?: number | null;
          vitorias?: number;
        };
        Relationships: [
          {
            foreignKeyName: "match_players_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_players_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "crew_members";
            referencedColumns: ["id"];
          },
        ];
      };
      notificacoes: {
        Row: {
          chave: string | null;
          corpo: string | null;
          criado_em: string;
          id: string;
          lida_em: string | null;
          link: string | null;
          push_enviado_em: string | null;
          tipo: string;
          titulo: string;
          user_id: string;
        };
        Insert: {
          chave?: string | null;
          corpo?: string | null;
          criado_em?: string;
          id?: string;
          lida_em?: string | null;
          link?: string | null;
          push_enviado_em?: string | null;
          tipo: string;
          titulo: string;
          user_id: string;
        };
        Update: {
          chave?: string | null;
          corpo?: string | null;
          criado_em?: string;
          id?: string;
          lida_em?: string | null;
          link?: string | null;
          push_enviado_em?: string | null;
          tipo?: string;
          titulo?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      matches: {
        Row: {
          avaliacao_ate: string | null;
          avisada_em: string | null;
          cidade: string;
          contagem_vitoria: string;
          crew_id: string | null;
          criado_em: string;
          data: string;
          descricao: string | null;
          finalizada_em: string | null;
          gols_limite: number | null;
          fuso: string;
          goleiros_fixos: boolean | null;
          horario: string;
          horario_fim: string | null;
          jogadores_por_time: number | null;
          id: string;
          local: string;
          local_link: string | null;
          minutos_tempo: number;
          mvp_fechado_em: string | null;
          mvp_id: string | null;
          cores_times: string[] | null;
          nomes_times: string[] | null;
          num_times: number;
          organizador_id: string;
          placar_estado: Json | null;
          placar_finalizado_em: string | null;
          placar_marcador: string | null;
          placar_marcador_desde: string | null;
          placar_atualizado_em: string | null;
          quantidade_vagas: number;
          status: string;
          tempos: number;
          tipo: string;
          titulo: string;
        };
        Insert: {
          avaliacao_ate?: string | null;
          avisada_em?: string | null;
          cidade: string;
          contagem_vitoria?: string;
          crew_id?: string | null;
          criado_em?: string;
          data: string;
          descricao?: string | null;
          finalizada_em?: string | null;
          gols_limite?: number | null;
          fuso?: string;
          goleiros_fixos?: boolean | null;
          horario: string;
          horario_fim?: string | null;
          jogadores_por_time?: number | null;
          id?: string;
          local: string;
          local_link?: string | null;
          minutos_tempo?: number;
          mvp_fechado_em?: string | null;
          mvp_id?: string | null;
          cores_times?: string[] | null;
          nomes_times?: string[] | null;
          num_times?: number;
          organizador_id: string;
          placar_estado?: Json | null;
          placar_finalizado_em?: string | null;
          placar_marcador?: string | null;
          placar_marcador_desde?: string | null;
          placar_atualizado_em?: string | null;
          quantidade_vagas: number;
          status?: string;
          tempos?: number;
          tipo?: string;
          titulo: string;
        };
        Update: {
          avaliacao_ate?: string | null;
          avisada_em?: string | null;
          cidade?: string;
          contagem_vitoria?: string;
          crew_id?: string | null;
          criado_em?: string;
          data?: string;
          descricao?: string | null;
          finalizada_em?: string | null;
          gols_limite?: number | null;
          fuso?: string;
          goleiros_fixos?: boolean | null;
          horario?: string;
          horario_fim?: string | null;
          jogadores_por_time?: number | null;
          id?: string;
          local?: string;
          local_link?: string | null;
          minutos_tempo?: number;
          mvp_fechado_em?: string | null;
          mvp_id?: string | null;
          cores_times?: string[] | null;
          nomes_times?: string[] | null;
          num_times?: number;
          organizador_id?: string;
          placar_estado?: Json | null;
          placar_finalizado_em?: string | null;
          placar_marcador?: string | null;
          placar_marcador_desde?: string | null;
          placar_atualizado_em?: string | null;
          quantidade_vagas?: number;
          status?: string;
          tempos?: number;
          tipo?: string;
          titulo?: string;
        };
        Relationships: [
          {
            foreignKeyName: "matches_crew_id_fkey";
            columns: ["crew_id"];
            isOneToOne: false;
            referencedRelation: "crews";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "matches_mvp_id_fkey";
            columns: ["mvp_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "matches_organizador_id_fkey";
            columns: ["organizador_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      assinaturas: {
        Row: {
          atualizado_em: string;
          cancela_no_fim: boolean;
          periodo_fim: string | null;
          plano: string | null;
          status: string;
          stripe_customer_id: string;
          stripe_subscription_id: string | null;
          user_id: string;
          usou_promocao: boolean;
        };
        Insert: {
          atualizado_em?: string;
          cancela_no_fim?: boolean;
          periodo_fim?: string | null;
          plano?: string | null;
          status?: string;
          stripe_customer_id: string;
          stripe_subscription_id?: string | null;
          user_id: string;
          usou_promocao?: boolean;
        };
        Update: {
          atualizado_em?: string;
          cancela_no_fim?: boolean;
          periodo_fim?: string | null;
          plano?: string | null;
          status?: string;
          stripe_customer_id?: string;
          stripe_subscription_id?: string | null;
          user_id?: string;
          usou_promocao?: boolean;
        };
        Relationships: [];
      };
      mensagens_da_turma: {
        Row: {
          apagada_em: string | null;
          autor_id: string | null;
          crew_id: string;
          criado_em: string;
          dados: Json | null;
          id: string;
          match_id: string | null;
          push_enviado_em: string | null;
          texto: string | null;
          tipo: string;
        };
        Insert: {
          apagada_em?: string | null;
          autor_id?: string | null;
          crew_id: string;
          criado_em?: string;
          dados?: Json | null;
          id?: string;
          match_id?: string | null;
          push_enviado_em?: string | null;
          texto?: string | null;
          tipo?: string;
        };
        Update: {
          apagada_em?: string | null;
          autor_id?: string | null;
          crew_id?: string;
          criado_em?: string;
          dados?: Json | null;
          id?: string;
          match_id?: string | null;
          push_enviado_em?: string | null;
          texto?: string | null;
          tipo?: string;
        };
        Relationships: [];
      };
      pagamentos_da_pelada: {
        Row: {
          marcado_por: string | null;
          match_id: string;
          member_id: string;
          pago_em: string | null;
        };
        Insert: {
          marcado_por?: string | null;
          match_id: string;
          member_id: string;
          pago_em?: string | null;
        };
        Update: {
          marcado_por?: string | null;
          match_id?: string;
          member_id?: string;
          pago_em?: string | null;
        };
        Relationships: [];
      };
      ligas: {
        Row: {
          crew_id: string;
          criada_por: string | null;
          criado_em: string;
          descricao: string | null;
          encerrada_em: string | null;
          fim: string;
          id: string;
          inicio: string;
          nome: string;
          pts_empate: number;
          pts_gol: number;
          pts_mvp: number;
          pts_presenca: number;
          pts_vitoria: number;
        };
        Insert: {
          crew_id: string;
          criada_por?: string | null;
          criado_em?: string;
          descricao?: string | null;
          encerrada_em?: string | null;
          fim: string;
          id?: string;
          inicio: string;
          nome: string;
          pts_empate?: number;
          pts_gol?: number;
          pts_mvp?: number;
          pts_presenca?: number;
          pts_vitoria?: number;
        };
        Update: {
          crew_id?: string;
          criada_por?: string | null;
          criado_em?: string;
          descricao?: string | null;
          encerrada_em?: string | null;
          fim?: string;
          id?: string;
          inicio?: string;
          nome?: string;
          pts_empate?: number;
          pts_gol?: number;
          pts_mvp?: number;
          pts_presenca?: number;
          pts_vitoria?: number;
        };
        Relationships: [];
      };
      destaques: {
        Row: {
          categoria: string;
          crew_id: string;
          criado_em: string;
          detalhe: string;
          id: string;
          member_id: string;
          nome: string;
          referencia: string;
          tipo: string;
          titulo: string;
          user_id: string | null;
          valor: number;
        };
        Insert: {
          categoria: string;
          crew_id: string;
          criado_em?: string;
          detalhe: string;
          id?: string;
          member_id: string;
          nome: string;
          referencia: string;
          tipo: string;
          titulo: string;
          user_id?: string | null;
          valor: number;
        };
        Update: {
          categoria?: string;
          crew_id?: string;
          criado_em?: string;
          detalhe?: string;
          id?: string;
          member_id?: string;
          nome?: string;
          referencia?: string;
          tipo?: string;
          titulo?: string;
          user_id?: string | null;
          valor?: number;
        };
        Relationships: [];
      };
      destaques_vistos: {
        Row: { crew_id: string; grupo: string; user_id: string; visto_em: string };
        Insert: { crew_id: string; grupo: string; user_id: string; visto_em?: string };
        Update: { crew_id?: string; grupo?: string; user_id?: string; visto_em?: string };
        Relationships: [];
      };
      premios_de_liga: {
        Row: {
          categoria: string;
          liga_id: string;
          member_id: string;
          nome: string;
          user_id: string | null;
          valor: number;
        };
        Insert: {
          categoria: string;
          liga_id: string;
          member_id: string;
          nome: string;
          user_id?: string | null;
          valor: number;
        };
        Update: {
          categoria?: string;
          liga_id?: string;
          member_id?: string;
          nome?: string;
          user_id?: string | null;
          valor?: number;
        };
        Relationships: [];
      };
      assinaturas_lojas: {
        Row: {
          atualizado_em: string;
          expira_em: string | null;
          loja: string;
          problema_no_pagamento: boolean;
          produto: string | null;
          renova: boolean;
          teste: boolean;
          user_id: string;
        };
        Insert: {
          atualizado_em?: string;
          expira_em?: string | null;
          loja: string;
          problema_no_pagamento?: boolean;
          produto?: string | null;
          renova?: boolean;
          teste?: boolean;
          user_id: string;
        };
        Update: {
          atualizado_em?: string;
          expira_em?: string | null;
          loja?: string;
          problema_no_pagamento?: boolean;
          produto?: string | null;
          renova?: boolean;
          teste?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      bloqueios: {
        Row: { bloqueado_id: string; criado_em: string; user_id: string };
        Insert: { bloqueado_id: string; criado_em?: string; user_id: string };
        Update: { bloqueado_id?: string; criado_em?: string; user_id?: string };
        Relationships: [];
      };
      nao_vou: {
        Row: { criado_em: string; match_id: string; user_id: string };
        Insert: { criado_em?: string; match_id: string; user_id: string };
        Update: { criado_em?: string; match_id?: string; user_id?: string };
        Relationships: [];
      };
      chat_da_turma_leitura: {
        Row: { crew_id: string; lida_ate: string; silenciado: boolean; user_id: string };
        Insert: { crew_id: string; lida_ate?: string; silenciado?: boolean; user_id: string };
        Update: { crew_id?: string; lida_ate?: string; silenciado?: boolean; user_id?: string };
        Relationships: [];
      };
      contatos: {
        Row: { atualizado_em: string; celular: string | null; id: string };
        Insert: { atualizado_em?: string; celular?: string | null; id: string };
        Update: { atualizado_em?: string; celular?: string | null; id?: string };
        Relationships: [];
      };
      conquistas: {
        Row: { codigo: string; ganha_em: string; user_id: string };
        Insert: { codigo: string; ganha_em?: string; user_id: string };
        Update: { codigo?: string; ganha_em?: string; user_id?: string };
        Relationships: [];
      };
      ranking_semanal: {
        Row: {
          posicao_cidade: number | null;
          posicao_geral: number;
          semana: string;
          user_id: string;
        };
        Insert: {
          posicao_cidade?: number | null;
          posicao_geral: number;
          semana: string;
          user_id: string;
        };
        Update: {
          posicao_cidade?: number | null;
          posicao_geral?: number;
          semana?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avaliacoes_recebidas: number;
          bio: string | null;
          capa: string | null;
          card_gerado_url: string | null;
          cidade: string | null;
          criado_em: string;
          eh_convidado: boolean;
          foto_url: string | null;
          handle: string | null;
          id: string;
          idioma: string;
          moldura: string | null;
          nome_exibicao: string;
          overall: number;
          peladas_jogadas: number;
          perfil_completo: boolean;
          plano: string;
          premium_ate: string | null;
          posicao_preferida: string | null;
          push_desligados: string[];
          tier_pendente: string | null;
          tier_reconhecido: string | null;
          tutoriais_vistos: string[];
          vezes_mvp: number;
          xp: number;
        };
        Insert: {
          avaliacoes_recebidas?: number;
          bio?: string | null;
          capa?: string | null;
          card_gerado_url?: string | null;
          cidade?: string | null;
          criado_em?: string;
          eh_convidado?: boolean;
          foto_url?: string | null;
          handle?: string | null;
          id: string;
          idioma?: string;
          moldura?: string | null;
          nome_exibicao: string;
          overall?: number;
          peladas_jogadas?: number;
          perfil_completo?: boolean;
          plano?: string;
          premium_ate?: string | null;
          posicao_preferida?: string | null;
          push_desligados?: string[];
          tier_pendente?: string | null;
          tier_reconhecido?: string | null;
          tutoriais_vistos?: string[];
          vezes_mvp?: number;
          xp?: number;
        };
        Update: {
          avaliacoes_recebidas?: number;
          bio?: string | null;
          capa?: string | null;
          card_gerado_url?: string | null;
          cidade?: string | null;
          criado_em?: string;
          eh_convidado?: boolean;
          foto_url?: string | null;
          handle?: string | null;
          id?: string;
          idioma?: string;
          moldura?: string | null;
          nome_exibicao?: string;
          overall?: number;
          peladas_jogadas?: number;
          perfil_completo?: boolean;
          plano?: string;
          premium_ate?: string | null;
          posicao_preferida?: string | null;
          push_desligados?: string[];
          tier_pendente?: string | null;
          tier_reconhecido?: string | null;
          tutoriais_vistos?: string[];
          vezes_mvp?: number;
          xp?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      eh_premium: { Args: { p_user: string }; Returns: boolean };
      esquecer_dispositivo: { Args: { p_token: string }; Returns: undefined };
      registrar_dispositivo: {
        Args: { p_token: string; p_plataforma?: string };
        Returns: undefined;
      };
      calcular_xp: { Args: { _uid: string }; Returns: number };
      convite_info: {
        Args: { p_token: string };
        Returns: {
          cidade: string;
          confirmados: number;
          data: string;
          descricao: string;
          horario: string;
          horario_fim: string;
          local: string;
          match_id: string;
          organizador_nome: string;
          quantidade_vagas: number;
          tipo: string;
          titulo: string;
        }[];
      };
      crew_goleiros: {
        Args: { p_ate?: string; p_crew_id: string; p_desde?: string };
        Returns: {
          foto_url: string | null;
          jogos: number;
          member_id: string;
          nome: string;
          peladas: number;
          peladas_no_periodo: number;
          sofridos: number;
          vitorias: number;
          defesas: number;
          sem_sofrer: number;
          user_id: string | null;
        }[];
      };
      assumir_placar: {
        Args: { p_match_id: string; p_so_se_livre?: boolean };
        Returns: string | null;
      };
      placar_ao_vivo: { Args: { p_match_id: string }; Returns: Json };
      marcar_destaque_visto: { Args: { p_crew_id: string; p_grupo: string }; Returns: undefined };
      crew_stats: {
        Args: { p_ate?: string; p_crew_id: string; p_desde?: string };
        Returns: {
          amarelos: number;
          assistencias: number;
          azuis: number;
          defesas: number;
          derrotas: number;
          vermelhos: number;
          empates: number;
          foto_url: string;
          gols: number;
          jogos: number;
          member_id: string;
          mvps: number;
          nome: string;
          peladas: number;
          user_id: string;
          vitorias: number;
        }[];
      };
      definir_admin: {
        Args: { p_admin: boolean; p_member_id: string };
        Returns: undefined;
      };
      apagar_meu_comentario_de_turma: { Args: { p_review_id: string }; Returns: undefined };
      avaliar_turma: {
        Args: {
          p_ambiente: number;
          p_comentario?: string;
          p_crew_id: string;
          p_estrutura: number;
          p_nivel: number;
          p_organizacao: number;
          p_pontualidade: number;
        };
        Returns: undefined;
      };
      cancelar_pedido_de_entrada: { Args: { p_crew_id: string }; Returns: undefined };
      comentarios_da_turma: {
        Args: { p_crew_id: string; p_limite?: number; p_pular?: number };
        Returns: {
          autor_foto: string | null;
          autor_id: string | null;
          autor_nome: string;
          comentario: string;
          criado_em: string;
          denunciei: boolean;
          id: string;
          meu: boolean;
          oculto: boolean;
          total: number;
        }[];
      };
      entrar_na_turma: {
        Args: { p_crew_id: string; p_member_id?: string; p_token?: string };
        Returns: string;
      };
      pedidos_da_turma: {
        Args: { p_crew_id: string };
        Returns: {
          avaliacoes_recebidas: number;
          cidade: string | null;
          criado_em: string;
          foto_url: string | null;
          handle: string | null;
          id: string;
          nome: string;
          overall: number;
          peladas: number;
          posicao: string | null;
          tier: string | null;
          user_id: string;
        }[];
      };
      pedir_entrada_na_turma: { Args: { p_crew_id: string }; Returns: undefined };
      publicar: {
        Args: {
          p_formato: string;
          p_tipo: string;
          p_ref: string;
          p_visibilidade: string;
          p_dados: Json;
        };
        Returns: string;
      };
      apagar_publicacao: { Args: { p_id: string }; Returns: undefined };
      reagir: { Args: { p_publicacao: string; p_tipo: string | null }; Returns: string | null };
      marcar_story_visto: { Args: { p_id: string }; Returns: undefined };
      feed_da_galera: {
        Args: { p_antes?: string | null; p_limite?: number };
        Returns: {
          id: string;
          autor_id: string;
          autor_nome: string;
          autor_handle: string | null;
          autor_foto: string | null;
          tipo: string;
          ref: string;
          dados: Json;
          visibilidade: string;
          criado_em: string;
          reacoes: Json;
          minha_reacao: string | null;
        }[];
      };
      stories_do_feed: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          autor_id: string;
          autor_nome: string;
          autor_foto: string | null;
          tipo: string;
          ref: string;
          dados: Json;
          criado_em: string;
          visto: boolean;
          vistos: number | null;
        }[];
      };
      turmas_da_cidade: {
        Args: { p_cidade: string };
        Returns: {
          aceita_pedidos: boolean;
          capa_url: string | null;
          crew_id: string;
          escudo_url: string | null;
          membros: number;
          nome: string;
          nota: number | null;
          peladas_finalizadas: number;
          proxima_pelada: string | null;
          seguidos: Json;
          seguidos_total: number;
          ultima_pelada: string | null;
        }[];
      };
      ranking_de_turmas: {
        Args: { p_cidade: string };
        Returns: {
          aceita_pedidos: boolean;
          avaliacoes: number;
          cidade: string | null;
          crew_id: string;
          escudo_url: string | null;
          membros: number;
          nome: string;
          nota: number | null;
          peladas: number;
          sou_membro: boolean;
        }[];
      };
      renovar_convite_da_turma: { Args: { p_crew_id: string }; Returns: string };
      responder_pedido_de_entrada: {
        Args: { p_aprovar: boolean; p_pedido_id: string };
        Returns: undefined;
      };
      resumo_da_turma: {
        Args: { p_crew_id: string };
        Returns: {
          aceita_pedidos: boolean;
          ambiente: number | null;
          estrutura: number | null;
          minha: Json | null;
          nivel: number | null;
          nota: number | null;
          organizacao: number | null;
          pedido: string | null;
          pontualidade: number | null;
          posso_avaliar: boolean;
          total: number;
        }[];
      };
      excluir_minha_conta: { Args: never; Returns: undefined };
      finalizar_peladas_vencidas: { Args: never; Returns: undefined };
      gere_pelada: { Args: { p_match_id: string }; Returns: boolean };
      gere_turma: { Args: { p_crew_id: string }; Returns: boolean };
      minhas_turmas: {
        Args: never;
        Returns: {
          artilheiro: string | null;
          artilheiro_gols: number | null;
          crew_id: string;
          membros: number;
          meus_gols: number;
          minha_posicao: number | null;
          nome: string;
          peladas: number;
          proxima_data: string | null;
          proxima_horario: string | null;
          proxima_id: string | null;
          sou_admin: boolean;
          sou_dono: boolean;
        }[];
      };
      pode_avaliar: {
        Args: { _avaliado: string; _avaliador: string; _match_id: string };
        Returns: boolean;
      };
      reivindicar_tier: { Args: never; Returns: string };
      excluir_turma: { Args: { p_crew_id: string }; Returns: undefined };
      apagar_meu_comentario: { Args: { p_evaluation_id: string }; Returns: undefined };
      comentarios_do_jogador: {
        Args: { p_limite?: number; p_pular?: number; p_user_id: string };
        Returns: {
          autor_foto: string | null;
          autor_id: string | null;
          autor_nome: string;
          comentario: string;
          criado_em: string;
          denunciei: boolean;
          id: string;
          meu: boolean;
          oculto: boolean;
          pelada: string | null;
          total: number;
        }[];
      };
      denunciar_comentario: {
        Args: { p_alvo_id: string; p_motivo?: string; p_tipo: string };
        Returns: undefined;
      };
      mvp_da_partida: {
        Args: { p_match_id: string };
        Returns: {
          avaliacoes: number;
          mvp_id: string;
          nota: number;
        }[];
      };
      membro_da_turma: { Args: { p_crew_id: string }; Returns: boolean };
      enviar_lista: { Args: { p_match_id: string }; Returns: string };
      responder_lista: { Args: { p_match_id: string; p_vou: boolean }; Returns: string };
      lista_da_pelada: { Args: { p_match_id: string }; Returns: Json };
      encerrar_mensagem: { Args: { p_id: string }; Returns: undefined };
      tabela_da_liga: {
        Args: { p_liga_id: string };
        Returns: {
          assistencias: number;
          defesas: number;
          derrotas: number;
          empates: number;
          foto_url: string | null;
          gols: number;
          jogos: number;
          member_id: string;
          mvps: number;
          nome: string;
          peladas: number;
          pontos: number;
          posicao: number;
          user_id: string | null;
          vitorias: number;
        }[];
      };
      criar_liga: {
        Args: {
          p_crew_id: string;
          p_nome: string;
          p_descricao: string | null;
          p_inicio: string;
          p_fim: string;
          p_pts_vitoria?: number;
          p_pts_empate?: number;
          p_pts_presenca?: number;
          p_pts_gol?: number;
          p_pts_mvp?: number;
        };
        Returns: string;
      };
      editar_liga: {
        Args: {
          p_liga_id: string;
          p_nome: string;
          p_descricao: string | null;
          p_fim: string;
          p_pts_vitoria: number;
          p_pts_empate: number;
          p_pts_presenca: number;
          p_pts_gol: number;
          p_pts_mvp: number;
        };
        Returns: undefined;
      };
      apagar_liga: { Args: { p_liga_id: string }; Returns: undefined };
      encerrar_liga: { Args: { p_liga_id: string }; Returns: undefined };
      denunciar_mensagem: { Args: { p_id: string; p_motivo?: string | null }; Returns: undefined };
      enviar_cobranca: {
        Args: { p_match_id: string; p_valor: number; p_pix?: string | null; p_moeda?: string };
        Returns: string;
      };
      marcar_pago: {
        Args: { p_match_id: string; p_member_id: string; p_pago: boolean };
        Returns: undefined;
      };
      cobranca_da_pelada: { Args: { p_match_id: string }; Returns: Json };
      marcar_chat_lido: { Args: { p_crew_id: string }; Returns: undefined };
      silenciar_chat: { Args: { p_crew_id: string; p_silenciar: boolean }; Returns: undefined };
      apagar_mensagem: { Args: { p_id: string }; Returns: undefined };
      chats_nao_lidos: {
        Args: never;
        Returns: { crew_id: string; nao_lidas: number; silenciado: boolean }[];
      };
      avaliacoes_da_pelada: {
        Args: { p_match_id: string };
        Returns: {
          avaliacoes: number;
          foto_url: string | null;
          handle: string | null;
          nome_exibicao: string;
          nota: number;
          posicao_preferida: string | null;
          user_id: string;
        }[];
      };
      quem_me_avaliou: {
        Args: { p_match_id: string };
        Returns: {
          avaliador_id: string | null;
          foto_url: string | null;
          handle: string | null;
          identificavel: boolean;
          nome: string | null;
          nota_geral: number;
          notas: Json;
          posicao: string | null;
        }[];
      };
      juntar_membros: {
        Args: { p_destino: string; p_origem: string };
        Returns: string;
      };
      medias_do_jogador: {
        Args: { p_user_id: string };
        Returns: {
          comportamento: number;
          controle: number;
          cruzamento: number;
          desarme: number;
          drible: number;
          elasticidade: number;
          finalizacao: number;
          fisico: number;
          jogo_aereo: number;
          jogo_pes: number;
          marcacao: number;
          nota_geral: number;
          notas_liberadas: boolean;
          passe: number;
          posicionamento_goleiro: number;
          reflexo: number;
          reposicao: number;
          saida_gol: number;
          total: number;
          total_goleiro: number;
          velocidade: number;
          visao: number;
        }[];
      };
      raio_x_do_jogador: { Args: never; Returns: Json };
      progresso_das_conquistas: {
        Args: { p_user: string };
        Returns: { codigo: string; meta: number; valor: number }[];
      };
      remover_da_turma: { Args: { p_member_id: string }; Returns: undefined };
      sair_da_turma: { Args: { p_crew_id: string }; Returns: undefined };
      salvar_placar: {
        Args: { p_match_id: string; p_payload: Json };
        Returns: undefined;
      };
      tier_do_jogador: {
        Args: { _avaliacoes: number; _overall: number; _xp: number };
        Returns: string;
      };
      tier_ordem: { Args: { _nome: string }; Returns: number };
      tirar_da_pelada: {
        Args: { p_match_id: string; p_user_id: string };
        Returns: undefined;
      };
      vincular_membro: {
        Args: { p_member_id: string; p_user_id: string };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
