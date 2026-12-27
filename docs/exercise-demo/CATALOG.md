# Demonstrações do catálogo de exercícios

## Cobertura

O catálogo oficial do backend possui 20 exercícios principais. Esta entrega adiciona demonstrações para 19 deles e mantém o vídeo de agachamento já aprovado:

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
| Agachamento | `agachamento` | Reutiliza o vídeo existente `squat-barbell.mp4` |
| Leg press | `leg-press` | Flexão e extensão no leg press |
| Cadeira extensora | `cadeira-extensora` | Extensão de joelhos |
| Mesa flexora | `mesa-flexora` | Flexão de joelhos em decúbito ventral |
| Stiff | `stiff` | Dobradiça de quadril com barra |
| Elevação de panturrilhas | `elevacao-panturrilhas` | Flexão plantar em pé |
| Abdominal na máquina | `abdominal` | Flexão controlada do tronco |
| Corrida | `corrida` | Corrida contínua na esteira |
| Bicicleta ergométrica | `bicicleta-ergometrica` | Pedalada contínua |

As variações de equipamento de um mesmo exercício reutilizam a demonstração do exercício principal. Exercícios personalizados não recebem demonstração automática.

## Padrão de renderização

- Personagem anatômico procedural reutilizável: corpo humanoide musculoso, cabeça lisa sem traços faciais, acabamento branco/cinza claro e short preto de treino.
- Músculos-alvo destacados diretamente na malha durante toda a execução: vermelho intenso para o grupo principal, vermelho/rosa suave para os secundários e acabamento neutro nos demais grupos.
- Materiais, iluminação, proporções e vistas lateral/frontal consistentes entre o agachamento e o restante do catálogo.
- Renderização local em Python/ModernGL; não depende de API externa nem de serviço proprietário de personagens.
- MP4 H.264 em 1080 × 1080.
- 60 FPS constantes.
- Duração de aproximadamente 6,2 segundos.
- Repetição contínua e silenciosa no player.
- Cadência controlada para movimentos de força; ciclo contínuo para corrida e bicicleta.

## Arquivos principais

- `scripts/render_squat.py`: renderizador do agachamento e referência de materiais, geometria, iluminação, câmeras e buffers do personagem.
- `scripts/render_exercise_catalog.py`: poses e movimentos do restante do catálogo.
- `src/features/training/components/ExerciseDemo.tsx`: registro estático de vídeos e player compartilhado.
- `src/features/training/screens/ExerciseDetailScreen.tsx`: seleciona a demonstração pelo slug retornado pela API.
- `src/features/training/components/MuscleTargetMap.tsx`: mapa atual reutilizado temporariamente nos demais exercícios, conforme decisão do produto.

## Geração local

Instale Python 3.12, FFmpeg, EGL/Mesa e as dependências:

```bash
python -m pip install numpy scikit-image moderngl pillow
python scripts/render_exercise_catalog.py --check
python scripts/render_exercise_catalog.py supino-reto
```

## Geração no GitHub Actions

O workflow `.github/workflows/render-exercise-catalog.yml` valida os perfis, renderiza os 19 vídeos em paralelo, verifica resolução/FPS/duração e publica todos em um único commit. Assim os jobs de render não concorrem para atualizar a branch.
