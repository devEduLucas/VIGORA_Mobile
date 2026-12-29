# Demonstrações do catálogo de exercícios

## Cobertura

O catálogo oficial do VIGORA possui 20 exercícios principais. O agachamento usa o renderizador de referência do Claude; os outros 19 movimentos são renderizados sobre o mesmo personagem e o mesmo rig anatômico. Cada movimento possui pose e ciclo próprios, com equipamentos coerentes com a variação principal cadastrada no backend.

| Exercício | Slug | Demonstração |
|---|---|---|
| Supino reto | `supino-reto` | Supino horizontal com barra |
| Supino inclinado | `supino-inclinado` | Supino em banco inclinado |
| Crucifixo | `crucifixo` | Abertura e fechamento dos braços |
| Desenvolvimento de ombros | `desenvolvimento-ombros` | Press acima da cabeça |
| Elevação lateral | `elevacao-lateral` | Abdução dos braços |
| Tríceps na polia | `triceps-polia` | Extensão de cotovelos na polia |
| Puxada alta | `puxada-alta` | Puxada da barra à parte superior do peito |
| Remada baixa | `remada-baixa` | Remada sentada |
| Remada curvada | `remada-curvada` | Remada com tronco inclinado |
| Rosca direta | `rosca-direta` | Flexão de cotovelos com barra |
| Rosca martelo | `rosca-martelo` | Flexão com pegada neutra |
| Agachamento | `agachamento` | Agachamento livre com barra |
| Leg press | `leg-press` | Flexão e extensão no leg press |
| Cadeira extensora | `cadeira-extensora` | Extensão de joelhos |
| Mesa flexora | `mesa-flexora` | Flexão de joelhos em decúbito ventral |
| Stiff | `stiff` | Dobradiça de quadril com barra |
| Elevação de panturrilhas | `elevacao-panturrilhas` | Flexão plantar em pé |
| Abdominal na máquina | `abdominal` | Flexão controlada do tronco |
| Corrida | `corrida` | Corrida contínua na esteira |
| Bicicleta ergométrica | `bicicleta-ergometrica` | Pedalada contínua |

As variações de equipamento de um mesmo exercício reutilizam a demonstração do exercício principal. Exercícios personalizados não recebem demonstração automática.

## Personagem-base — preservar sem redesenhar

O pacote recebido do Claude contém o personagem anatômico de referência. Estes arquivos definem a identidade visual e devem permanecer compartilhados por todos os exercícios:

- `scripts/character.py`: malha, rig de 52 ossos, pesos de pele, subdivisão Catmull–Clark, skinning por dual quaternion, escultura, materiais e estúdio de renderização.
- `scripts/muscles.py`: mapa anatômico e contornos que determinam as regiões musculares.
- `scripts/render_squat_realistic.py`: execução de agachamento do pacote de referência.
- `scripts/character.npz`: dados derivados de geometria, faces, pesos, juntas e hierarquia; gerado pelo workflow a partir da origem fixada abaixo.

Para criar um novo exercício, altere somente a pose/execução e os grupos musculares destacados em `scripts/render_exercise_catalog.py`. Não altere a malha, os materiais, o rig, as proporções ou a escultura do personagem-base.

## Origem e reconstrução verificável do modelo

O modelo é construído a partir dos assets CC0 do MPFB2, fixados no commit:

`makehumancommunity/mpfb2@30c159e4632ce72a6c0c6ec9650987cf432608cc`

O workflow clona essa revisão para `mpfb2/` e executa:

```bash
python scripts/restore_character_asset.py
```

O script gera `scripts/character.npz` por meio da função `build()` original do personagem e compara SHA-256 de cada array com o arquivo do ZIP de referência. A verificação cobre vértices, faces, pesos de pele, juntas, nomes e hierarquia dos ossos. Se qualquer dado divergir, a geração é interrompida e nenhum MP4 é publicado.

O MPFB2 declara os seus assets de modelo, morph targets, texturas, roupas e rigs sob CC0 1.0 Universal. A rotina usa apenas o mesh base, os targets masculinos selecionados e o rig/weights game-engine.

## Padrão de renderização

- O mesmo personagem-base é utilizado em todas as execuções.
- Apenas a pose das articulações, a execução, os equipamentos e os grupos musculares destacados mudam de exercício para exercício.
- Banco reto/inclinado, barra, halteres, estruturas de polia com acessórios, bancos de remada, aparelhos de pernas, abdominal, esteira e bicicleta são representados conforme o movimento principal.
- As demonstrações representam a variação principal do catálogo; variações alternativas do mesmo exercício reutilizam o vídeo-base.
- Músculo principal em vermelho intenso; músculos secundários em vermelho suave.
- MP4 H.264 em 1080 × 1080, 60 FPS e aproximadamente 6,2 segundos.
- Repetição silenciosa e contínua no player Expo Video.
- Movimentos de força com cadência excêntrica/concentrica; corrida e bicicleta em ciclo contínuo.

## Arquivos principais

- `scripts/render_squat_realistic.py`: renderizador do agachamento.
- `scripts/render_exercise_catalog.py`: poses, animações e grupos musculares dos outros 19 movimentos.
- `src/features/training/components/ExerciseDemo.tsx`: player compartilhado, selecionado pelo slug do exercício.
- `src/features/training/screens/ExerciseDetailScreen.tsx`: integra o vídeo e a referência visual muscular abaixo de cada demonstração disponível.
- `src/features/training/components/MuscleTargetMap.tsx`: reutiliza temporariamente a imagem anatômica do agachamento em todos os exercícios com demonstração; a legenda identifica a imagem como provisória para não confundir os músculos destacados com o alvo real dos demais exercícios.

## Geração local

Instale Python 3.12, FFmpeg, EGL/Mesa, NumPy, SciPy, ModernGL e Pillow. Disponibilize a revisão fixada do MPFB2 em `mpfb2/`:

```bash
git clone https://github.com/makehumancommunity/mpfb2.git mpfb2
git -C mpfb2 checkout 30c159e4632ce72a6c0c6ec9650987cf432608cc
python -m pip install numpy scipy moderngl pillow
python scripts/restore_character_asset.py
python scripts/render_exercise_catalog.py --check
python scripts/render_exercise_catalog.py supino-reto
python scripts/render_squat_realistic.py
```

O comando `--check` valida os 19 perfis, a geometria transformada e o comprimento dos segmentos ósseos. O renderizador requer um contexto OpenGL/EGL.

## GitHub Actions

O workflow `.github/workflows/render-exercise-catalog.yml` reconstrói e valida o personagem em cada job, compara automaticamente os slugs do player mobile com os do renderizador, verifica os 19 perfis, renderiza os 19 exercícios em paralelo e valida o MP4 do agachamento de referência. Os MP4s e o `character.npz` são publicados em um único commit na branch `feat/exercise-demo-catalog`, evitando disputas de escrita entre os jobs.
