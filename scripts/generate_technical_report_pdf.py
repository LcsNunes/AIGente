from __future__ import annotations

import re
import unicodedata
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    ListFlowable,
    ListItem,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.tableofcontents import TableOfContents

ROOT = Path(__file__).resolve().parent.parent
SOURCE_MD = ROOT / "DOCUMENTACAO-TECNICA-SISTEMA.md"
OUTPUT_PDF = ROOT / "output" / "pdf" / "RELATORIO-TECNICO-AGENTE-TELEGRAM.pdf"

TITLE = "Relatório Técnico - Agente Telegram"
SUBTITLE = "Sistema de Consulta de Repositórios via Telegram"
AUTHOR = "Lucas Porfirio Nunes"
CITY = "FLORIANÓPOLIS - SC"
YEAR = "2026"

LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
BOLD_RE = re.compile(r"\*\*([^*]+)\*\*")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
NUMBERED_RE = re.compile(r"^\d+\.\s+")
WORD_RE = re.compile(r"\b[A-Za-z][A-Za-z-]*\b")

FONT_SERIF = "ReportSerif"
FONT_SERIF_BOLD = "ReportSerif-Bold"
FONT_SERIF_ITALIC = "ReportSerif-Italic"
FONT_SANS = "ReportSans"
FONT_SANS_BOLD = "ReportSans-Bold"

ACCENT_DARK = colors.HexColor("#1F3A5F")
ACCENT_MID = colors.HexColor("#5B7495")
ACCENT_LIGHT = colors.HexColor("#D9E5F2")
TEXT_PRIMARY = colors.HexColor("#111827")
TEXT_SECONDARY = colors.HexColor("#374151")
TEXT_MUTED = colors.HexColor("#4B5563")
PAGE_RULE = colors.HexColor("#9AA3AF")
CONTENT_WIDTH = A4[0] - (5.0 * cm)

PT_BR_REPLACEMENTS = {
    "administracao": "administração",
    "administrativas": "administrativas",
    "alem": "além",
    "analise": "análise",
    "aplicacao": "aplicação",
    "aplicacoes": "aplicações",
    "area": "área",
    "arquitetura": "arquitetura",
    "assincrona": "assíncrona",
    "assincrono": "assíncrono",
    "ate": "até",
    "atraves": "através",
    "atualizacao": "atualização",
    "atualizacoes": "atualizações",
    "autenticacao": "autenticação",
    "automatica": "automática",
    "automatica": "automática",
    "automaticamente": "automaticamente",
    "automatico": "automático",
    "avaliacao": "avaliação",
    "basico": "básico",
    "basicos": "básicos",
    "basica": "básica",
    "bonus": "bônus",
    "codigo": "código",
    "codigos": "códigos",
    "comecar": "começar",
    "composicao": "composição",
    "comunicacao": "comunicação",
    "confianca": "confiança",
    "constroi": "constrói",
    "configuracao": "configuração",
    "configuracoes": "configurações",
    "contem": "contém",
    "conteudo": "conteúdo",
    "conteudos": "conteúdos",
    "conversacional": "conversacional",
    "critica": "crítica",
    "critico": "crítico",
    "criticos": "críticos",
    "citacao": "citação",
    "citacoes": "citações",
    "custos": "custos",
    "descricao": "descrição",
    "dependencia": "dependência",
    "desvantagens": "desvantagens",
    "diretorios": "diretórios",
    "distribuida": "distribuída",
    "documentacao": "documentação",
    "dinamica": "dinâmica",
    "dinamico": "dinâmico",
    "edicao": "edição",
    "embora": "embora",
    "entre": "entre",
    "evidencia": "evidência",
    "evolucao": "evolução",
    "execucao": "execução",
    "extensao": "extensão",
    "extensoes": "extensões",
    "explicacao": "explicação",
    "explicita": "explícita",
    "explicitas": "explícitas",
    "explicito": "explícito",
    "explicitos": "explícitos",
    "flexivel": "flexível",
    "fluido": "fluido",
    "funcao": "função",
    "funcoes": "funções",
    "funcionais": "funcionais",
    "geracao": "geração",
    "governanca": "governança",
    "grafico": "gráfico",
    "graficos": "gráficos",
    "hibrida": "híbrida",
    "hibrido": "híbrido",
    "historica": "histórica",
    "historicas": "históricas",
    "historico": "histórico",
    "historicos": "históricos",
    "incluido": "incluído",
    "identificacao": "identificação",
    "indices": "índices",
    "indice": "índice",
    "informacao": "informação",
    "informacoes": "informações",
    "instrucao": "instrução",
    "integracao": "integração",
    "integracoes": "integrações",
    "introducao": "introdução",
    "invalida": "inválida",
    "invés": "invés",
    "ja": "já",
    "latencia": "latência",
    "limitacoes": "limitações",
    "logica": "lógica",
    "maquina": "máquina",
    "maquinas": "máquinas",
    "maturidade": "maturidade",
    "media": "média",
    "memoria": "memória",
    "metodo": "método",
    "metodos": "métodos",
    "minimo": "mínimo",
    "modulo": "módulo",
    "modulos": "módulos",
    "monolitico": "monolítico",
    "multiplas": "múltiplas",
    "nao": "não",
    "necessario": "necessário",
    "necessarios": "necessários",
    "observacao": "observação",
    "operacao": "operação",
    "operacoes": "operações",
    "otica": "ótica",
    "pagina": "página",
    "paginas": "páginas",
    "padrao": "padrão",
    "paginacao": "paginação",
    "persistencia": "persistência",
    "politicas": "políticas",
    "possivel": "possível",
    "possiveis": "possíveis",
    "pratico": "prático",
    "pratica": "prática",
    "praticas": "práticas",
    "producao": "produção",
    "prototipo": "protótipo",
    "propria": "própria",
    "proprio": "próprio",
    "proprios": "próprios",
    "proxima": "próxima",
    "proximo": "próximo",
    "protecao": "proteção",
    "publico": "público",
    "publicos": "públicos",
    "qualidade": "qualidade",
    "rapida": "rápida",
    "recuperacao": "recuperação",
    "recuperacoes": "recuperações",
    "recencia": "recência",
    "reindexacao": "reindexação",
    "relacao": "relação",
    "relatorio": "relatório",
    "repositorio": "repositório",
    "repositorios": "repositórios",
    "resiliencia": "resiliência",
    "resolucao": "resolução",
    "restricoes": "restrições",
    "revisao": "revisão",
    "risco": "risco",
    "sanitizacao": "sanitização",
    "semantica": "semântica",
    "semanticas": "semânticas",
    "semantico": "semântico",
    "semanticos": "semânticos",
    "seguranca": "segurança",
    "servico": "serviço",
    "servicos": "serviços",
    "sao": "são",
    "simetrico": "simétrico",
    "sincrona": "síncrona",
    "sincrono": "síncrono",
    "sincronizacao": "sincronização",
    "so": "só",
    "solucao": "solução",
    "solucoes": "soluções",
    "suites": "suítes",
    "suite": "suíte",
    "sumario": "sumário",
    "sumarizacao": "sumarização",
    "sintese": "síntese",
    "tecnica": "técnica",
    "tecnicas": "técnicas",
    "tecnico": "técnico",
    "tecnicos": "técnicos",
    "topico": "tópico",
    "topicos": "tópicos",
    "tradução": "tradução",
    "trilha": "trilha",
    "unico": "único",
    "unica": "única",
    "util": "útil",
    "uteis": "úteis",
    "usuario": "usuário",
    "usuarios": "usuários",
    "validacao": "validação",
    "validacoes": "validações",
    "alucinacao": "alucinação",
    "avancada": "avançada",
    "avancadas": "avançadas",
    "comparacao": "comparação",
    "confiavel": "confiável",
    "coincidencia": "coincidência",
    "demonstracao": "demonstração",
    "distribuido": "distribuído",
    "distribuidos": "distribuídos",
    "distribuidas": "distribuídas",
    "enderecado": "endereçado",
    "enderecados": "endereçados",
    "enderecadas": "endereçadas",
    "metrica": "métrica",
    "metricas": "métricas",
    "nivel": "nível",
    "niveis": "níveis",
    "protecoes": "proteções",
    "reutilizacao": "reutilização",
    "rotacao": "rotação",
    "aplicavel": "aplicável",
    "atomica": "atômica",
    "binarios": "binários",
    "comentarios": "comentários",
    "efemero": "efêmero",
    "estaveis": "estáveis",
    "formatacao": "formatação",
    "generico": "genérico",
    "heuristica": "heurística",
    "implementacao": "implementação",
    "instancias": "instâncias",
    "legivel": "legível",
    "manutencao": "manutenção",
    "orquestracao": "orquestração",
    "pragmatico": "pragmático",
    "reforcos": "reforços",
    "saida": "saída",
    "mitigacoes": "mitigações",
    "variavel": "variável",
    "variaveis": "variáveis",
    "varias": "várias",
    "veiculo": "veículo",
    "versao": "versão",
    "visao": "visão",
    "voce": "você",
    "voces": "vocês",
}

PT_BR_PHRASES = [
    ("retrieval augmented generation", "retrieval augmented generation"),
    ("projectindex", "ProjectIndex"),
]


def register_fonts() -> None:
    fonts_dir = Path("C:/Windows/Fonts")
    pdfmetrics.registerFont(TTFont(FONT_SERIF, str(fonts_dir / "times.ttf")))
    pdfmetrics.registerFont(TTFont(FONT_SERIF_BOLD, str(fonts_dir / "timesbd.ttf")))
    pdfmetrics.registerFont(TTFont(FONT_SERIF_ITALIC, str(fonts_dir / "timesi.ttf")))
    pdfmetrics.registerFont(TTFont(FONT_SANS, str(fonts_dir / "arial.ttf")))
    pdfmetrics.registerFont(TTFont(FONT_SANS_BOLD, str(fonts_dir / "arialbd.ttf")))
    pdfmetrics.registerFontFamily(
        FONT_SERIF,
        normal=FONT_SERIF,
        bold=FONT_SERIF_BOLD,
        italic=FONT_SERIF_ITALIC,
        boldItalic=FONT_SERIF_BOLD,
    )
    pdfmetrics.registerFontFamily(
        FONT_SANS,
        normal=FONT_SANS,
        bold=FONT_SANS_BOLD,
        italic=FONT_SANS,
        boldItalic=FONT_SANS_BOLD,
    )


class ReportDocTemplate(BaseDocTemplate):
    def __init__(self, filename: str, **kwargs):
        super().__init__(filename, **kwargs)
        frame = Frame(
            self.leftMargin,
            self.bottomMargin,
            self.width,
            self.height,
            id="body",
        )
        template = PageTemplate(id="report", frames=[frame], onPage=self.draw_page)
        self.addPageTemplates([template])

    def draw_page(self, canvas, doc):  # type: ignore[no-untyped-def]
        if doc.page == 1:
            return

        canvas.saveState()
        width, height = A4
        canvas.setFillColor(ACCENT_DARK)
        canvas.rect(doc.leftMargin, height - 1.45 * cm, 2.4 * cm, 0.07 * cm, stroke=0, fill=1)
        canvas.setStrokeColor(PAGE_RULE)
        canvas.setLineWidth(0.5)
        canvas.line(doc.leftMargin, height - 1.6 * cm, width - doc.rightMargin, height - 1.6 * cm)
        canvas.setFont(FONT_SERIF_ITALIC, 9)
        canvas.setFillColor(TEXT_SECONDARY)
        canvas.drawString(doc.leftMargin, height - 1.3 * cm, TITLE)
        canvas.setFont(FONT_SERIF, 9)
        canvas.setFillColor(TEXT_MUTED)
        canvas.drawRightString(width - doc.rightMargin, 1.2 * cm, f"Página {doc.page}")
        canvas.restoreState()

    def afterFlowable(self, flowable):  # type: ignore[no-untyped-def]
        if not isinstance(flowable, Paragraph):
            return

        level_map = {"Heading1": 0, "Heading2": 1, "Heading3": 2}
        level = level_map.get(flowable.style.name)
        if level is None:
            return

        text = flowable.getPlainText()
        key = f"outline-{self.page}-{hash(text)}"
        self.canv.bookmarkPage(key)
        self.canv.addOutlineEntry(text, key, level=level, closed=False)
        self.notify("TOCEntry", (level, text, self.page))


def build_styles():
    sample = getSampleStyleSheet()
    styles = {
        "Body": ParagraphStyle(
            "Body",
            parent=sample["BodyText"],
            fontName=FONT_SERIF,
            fontSize=10.7,
            leading=15.8,
            spaceAfter=8.5,
            alignment=TA_JUSTIFY,
            textColor=TEXT_PRIMARY,
        ),
        "Heading1": ParagraphStyle(
            "Heading1",
            parent=sample["Heading1"],
            fontName=FONT_SERIF_BOLD,
            fontSize=15.8,
            leading=18.6,
            spaceBefore=12,
            spaceAfter=4,
            keepWithNext=True,
            textColor=ACCENT_DARK,
        ),
        "Heading2": ParagraphStyle(
            "Heading2",
            parent=sample["Heading2"],
            fontName=FONT_SERIF_BOLD,
            fontSize=12.9,
            leading=15.4,
            spaceBefore=10,
            spaceAfter=3,
            keepWithNext=True,
            textColor=ACCENT_DARK,
        ),
        "Heading3": ParagraphStyle(
            "Heading3",
            parent=sample["Heading3"],
            fontName=FONT_SERIF_BOLD,
            fontSize=11.2,
            leading=13.5,
            spaceBefore=6,
            spaceAfter=5,
            keepWithNext=True,
            textColor=TEXT_PRIMARY,
        ),
        "Bullet": ParagraphStyle(
            "Bullet",
            parent=sample["BodyText"],
            fontName=FONT_SERIF,
            fontSize=10.6,
            leading=15.4,
            leftIndent=16,
            firstLineIndent=-11,
            spaceAfter=4.5,
            alignment=TA_LEFT,
            textColor=TEXT_PRIMARY,
        ),
        "Caption": ParagraphStyle(
            "Caption",
            parent=sample["BodyText"],
            fontName=FONT_SERIF_ITALIC,
            fontSize=9,
            leading=11,
            alignment=TA_CENTER,
            textColor=TEXT_SECONDARY,
            spaceBefore=6,
            spaceAfter=2,
        ),
        "Source": ParagraphStyle(
            "Source",
            parent=sample["BodyText"],
            fontName=FONT_SERIF,
            fontSize=8.5,
            leading=10,
            alignment=TA_CENTER,
            textColor=TEXT_MUTED,
            spaceAfter=10,
        ),
        "TOCTitle": ParagraphStyle(
            "TOCTitle",
            parent=sample["Heading1"],
            fontName=FONT_SERIF_BOLD,
            fontSize=16,
            leading=19,
            alignment=TA_LEFT,
            textColor=ACCENT_DARK,
            spaceAfter=4,
        ),
        "CoverSmall": ParagraphStyle(
            "CoverSmall",
            parent=sample["BodyText"],
            fontName=FONT_SANS_BOLD,
            fontSize=13,
            leading=16,
            alignment=TA_CENTER,
            textColor=TEXT_SECONDARY,
            allCaps=True,
        ),
        "CoverBig": ParagraphStyle(
            "CoverBig",
            parent=sample["Heading1"],
            fontName=FONT_SANS_BOLD,
            fontSize=23,
            leading=28,
            alignment=TA_CENTER,
            textColor=TEXT_PRIMARY,
        ),
        "CoverMedium": ParagraphStyle(
            "CoverMedium",
            parent=sample["Heading2"],
            fontName=FONT_SANS_BOLD,
            fontSize=16,
            leading=20,
            alignment=TA_CENTER,
            textColor=TEXT_SECONDARY,
        ),
        "CoverAuthor": ParagraphStyle(
            "CoverAuthor",
            parent=sample["BodyText"],
            fontName=FONT_SANS_BOLD,
            fontSize=12.2,
            leading=15,
            alignment=TA_CENTER,
            textColor=TEXT_SECONDARY,
        ),
        "CoverBadge": ParagraphStyle(
            "CoverBadge",
            parent=sample["BodyText"],
            fontName=FONT_SANS_BOLD,
            fontSize=11.5,
            leading=14,
            alignment=TA_CENTER,
            textColor=colors.white,
        ),
    }
    return styles


def build_heading_block(text: str, style_name: str, styles: dict[str, ParagraphStyle]):
    items: list[object] = [Paragraph(normalize_inline(text), styles[style_name])]

    if style_name == "Heading1":
        rule = Table(
            [["", ""]],
            colWidths=[2.8 * cm, CONTENT_WIDTH - (2.8 * cm)],
            rowHeights=[0.12 * cm],
        )
        rule.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, 0), ACCENT_DARK),
                    ("BACKGROUND", (1, 0), (1, 0), ACCENT_LIGHT),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ]
            )
        )
        items.extend([Spacer(0, 0.06 * cm), rule, Spacer(0, 0.18 * cm)])
    elif style_name == "Heading2":
        rule = Table(
            [["", ""]],
            colWidths=[1.6 * cm, CONTENT_WIDTH - (1.6 * cm)],
            rowHeights=[0.08 * cm],
        )
        rule.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, 0), ACCENT_MID),
                    ("BACKGROUND", (1, 0), (1, 0), colors.HexColor("#E5E7EB")),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ]
            )
        )
        items.extend([Spacer(0, 0.05 * cm), rule, Spacer(0, 0.14 * cm)])

    return KeepTogether(items)


def normalize_inline(text: str) -> str:
    text = LINK_RE.sub(r"\1 (\2)", text)
    parts = re.split(r"(`[^`]+`)", text)
    rendered: list[str] = []

    for part in parts:
        if not part:
            continue
        if part.startswith("`") and part.endswith("`"):
            rendered.append(f'<font name="Courier">{escape(part[1:-1])}</font>')
            continue

        corrected = correct_pt_br_text(part)
        escaped = escape(corrected)
        escaped = BOLD_RE.sub(r"<b>\1</b>", escaped)
        rendered.append(escaped)

    return "".join(rendered)


def correct_pt_br_text(text: str) -> str:
    for source, target in PT_BR_PHRASES:
        text = text.replace(source, target)

    def replace_word(match: re.Match[str]) -> str:
        original = match.group(0)
        replacement = PT_BR_REPLACEMENTS.get(original.lower())
        if not replacement:
            return original

        if original.isupper():
            return replacement.upper()
        if original[0].isupper() and original[1:].islower():
            return replacement[:1].upper() + replacement[1:]
        return replacement

    return WORD_RE.sub(replace_word, text)


def normalize_heading_key(text: str) -> str:
    normalized = unicodedata.normalize("NFD", text.casefold())
    return "".join(char for char in normalized if unicodedata.category(char) != "Mn")


def add_arrow(drawing: Drawing, x1: float, y1: float, x2: float, y2: float) -> None:
    drawing.add(Line(x1, y1, x2, y2, strokeColor=colors.HexColor("#4B5563"), strokeWidth=1))
    if x2 == x1 and y2 == y1:
        return
    if abs(x2 - x1) > abs(y2 - y1):
        sign = 1 if x2 > x1 else -1
        drawing.add(
            Polygon(
                [
                    x2,
                    y2,
                    x2 - 6 * sign,
                    y2 + 3,
                    x2 - 6 * sign,
                    y2 - 3,
                ],
                fillColor=colors.HexColor("#4B5563"),
                strokeColor=colors.HexColor("#4B5563"),
            )
        )
    else:
        sign = 1 if y2 > y1 else -1
        drawing.add(
            Polygon(
                [
                    x2,
                    y2,
                    x2 - 3,
                    y2 - 6 * sign,
                    x2 + 3,
                    y2 - 6 * sign,
                ],
                fillColor=colors.HexColor("#4B5563"),
                strokeColor=colors.HexColor("#4B5563"),
            )
        )


def add_polyline(drawing: Drawing, points: list[tuple[float, float]]) -> None:
    if len(points) < 2:
        return

    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        drawing.add(Line(x1, y1, x2, y2, strokeColor=colors.HexColor("#4B5563"), strokeWidth=1))


def add_polyline_arrow(drawing: Drawing, points: list[tuple[float, float]]) -> None:
    if len(points) < 2:
        return

    add_polyline(drawing, points[:-1])
    (x1, y1), (x2, y2) = points[-2], points[-1]
    add_arrow(drawing, x1, y1, x2, y2)


def add_box(
    drawing: Drawing,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
    fill: str,
    font_size: float = 8,
    line_height: float = 10,
) -> None:
    drawing.add(
        Rect(
            x,
            y,
            w,
            h,
            rx=6,
            ry=6,
            fillColor=colors.HexColor(fill),
            strokeColor=colors.HexColor("#334155"),
            strokeWidth=1,
        )
    )
    lines = text.split("\n")
    start_y = y + h / 2 + ((len(lines) - 1) * line_height) / 2
    for index, line in enumerate(lines):
        drawing.add(
            String(
                x + w / 2,
                start_y - index * line_height,
                line,
                textAnchor="middle",
                fontName=FONT_SANS_BOLD,
                fontSize=font_size,
                fillColor=colors.HexColor("#111827"),
            )
        )


def build_figure(title: str, drawing: Drawing, styles: dict[str, ParagraphStyle]):
    return KeepTogether(
        [
            Spacer(0, 4),
            drawing,
            Paragraph(normalize_inline(title), styles["Caption"]),
            Paragraph("Fonte: Autoria própria, 2026.", styles["Source"]),
        ]
    )


def architecture_figure(styles: dict[str, ParagraphStyle]):
    drawing = Drawing(500, 275)
    add_box(drawing, 15, 214, 100, 34, "Telegram\nGroup", "#E5E7EB")
    add_box(drawing, 135, 214, 95, 34, "Webhook\nTelegram", "#DBEAFE")
    add_box(drawing, 250, 214, 105, 34, "TelegramBot\nService", "#BFDBFE")
    add_box(drawing, 380, 214, 95, 34, "Telegram\nAPI", "#E5E7EB")

    add_box(drawing, 190, 146, 125, 36, "AnswerService", "#DDD6FE")
    add_box(drawing, 30, 146, 125, 36, "ProjectResolver", "#E0E7FF")
    add_box(drawing, 370, 146, 100, 36, "Retriever", "#FEF3C7")

    add_box(drawing, 30, 86, 125, 36, "ProjectRegistry", "#F3F4F6")
    add_box(drawing, 190, 86, 125, 36, "RepositoryIndexer", "#FDE68A")
    add_box(drawing, 325, 92, 70, 24, "OpenAI", "#FCE7F3")
    add_box(drawing, 405, 92, 70, 24, "Ollama", "#FCE7F3")

    add_box(drawing, 15, 20, 120, 32, "RuntimeStorage", "#ECFCCB")
    add_box(drawing, 155, 20, 120, 32, "GitHubClient", "#D1FAE5")
    add_box(drawing, 300, 20, 90, 32, "LLM Provider", "#FBCFE8")
    add_box(drawing, 425, 20, 60, 32, "Usage\nTracker", "#F3E8FF")

    add_arrow(drawing, 115, 231, 135, 231)
    add_arrow(drawing, 230, 231, 250, 231)
    add_arrow(drawing, 355, 231, 380, 231)

    add_polyline_arrow(drawing, [(302, 214), (302, 182)])
    add_arrow(drawing, 190, 164, 155, 164)
    add_arrow(drawing, 315, 164, 370, 164)
    add_arrow(drawing, 92, 146, 92, 122)
    add_arrow(drawing, 252, 146, 252, 122)

    add_polyline_arrow(drawing, [(92, 86), (92, 60), (75, 60), (75, 52)])
    add_polyline_arrow(drawing, [(215, 52), (215, 86)])
    add_polyline_arrow(drawing, [(360, 92), (360, 52)])
    add_polyline_arrow(drawing, [(440, 92), (440, 60), (380, 60), (380, 52)])
    add_arrow(drawing, 390, 36, 425, 36)

    return build_figure("Figura 1 - Arquitetura geral da solução.", drawing, styles)


def question_flow_figure(styles: dict[str, ParagraphStyle]):
    drawing = Drawing(500, 320)
    steps = [
        (145, 278, 210, 28, "1. Pergunta no Telegram", "#E5E7EB"),
        (145, 236, 210, 28, "2. Validação de chat e rate limit", "#DBEAFE"),
        (145, 194, 210, 28, "3. Resolução do repositório", "#DDD6FE"),
        (145, 152, 210, 28, "4. Carrega índice local", "#ECFCCB"),
        (145, 110, 210, 28, "5. Retrieval dos chunks", "#FEF3C7"),
        (145, 68, 210, 28, "6. Resposta do provider LLM", "#FCE7F3"),
        (145, 26, 210, 28, "7. Retorno ao grupo", "#E5E7EB"),
    ]

    for x, y, w, h, text, fill in steps:
        add_box(drawing, x, y, w, h, text, fill)

    for current, nxt in zip(steps, steps[1:]):
        _, y1, _, _, _, _ = current
        _, y2, _, _, _, _ = nxt
        add_arrow(drawing, 250, y1, 250, y2 + 28)

    add_box(drawing, 385, 136, 95, 60, "Se índice não\nexiste ou está\nstale:\nexecuta sync", "#FDE68A", font_size=8.5, line_height=10)
    add_polyline_arrow(drawing, [(355, 166), (370, 166), (370, 166), (385, 166)])
    add_polyline_arrow(drawing, [(385, 148), (370, 148), (370, 124), (355, 124)])

    add_box(drawing, 20, 176, 105, 56, "GitHub resolve\nrepositório,\nvalida acesso e\nbusca snapshot", "#D1FAE5", font_size=8.0, line_height=9.4)
    add_polyline_arrow(drawing, [(125, 204), (145, 208)])
    add_polyline_arrow(drawing, [(125, 188), (132, 188), (132, 166), (145, 166)])

    return build_figure("Figura 2 - Fluxo principal de pergunta e resposta.", drawing, styles)


def indexing_figure(styles: dict[str, ParagraphStyle]):
    drawing = Drawing(500, 220)
    labels = [
        (20, 164, 95, 32, "Projeto\nresolvido", "#E5E7EB"),
        (135, 164, 120, 32, "Busca snapshot\ndo repositório", "#D1FAE5"),
        (275, 164, 90, 32, "Chunker", "#FDE68A"),
        (385, 164, 90, 32, "Embeddings", "#FBCFE8"),
        (300, 92, 95, 32, "ProjectIndex\nJSON", "#ECFCCB"),
        (405, 92, 80, 32, "RuntimeStorage", "#DBEAFE"),
    ]
    for x, y, w, h, text, fill in labels:
        add_box(drawing, x, y, w, h, text, fill)

    add_arrow(drawing, 115, 180, 135, 180)
    add_arrow(drawing, 255, 180, 275, 180)
    add_arrow(drawing, 365, 180, 385, 180)
    add_polyline_arrow(drawing, [(320, 164), (320, 132), (347, 132), (347, 124)])
    add_polyline_arrow(drawing, [(430, 164), (430, 142), (380, 142), (380, 124)])
    add_arrow(drawing, 395, 108, 405, 108)

    add_box(drawing, 30, 20, 90, 24, "README", "#F3F4F6")
    add_box(drawing, 140, 20, 90, 24, "Arquivos", "#F3F4F6")
    add_box(drawing, 250, 20, 90, 24, "Commits", "#F3F4F6")
    add_box(drawing, 360, 20, 100, 24, "Pull requests", "#F3F4F6")

    bus_y = 66
    source_centers = [75, 185, 295, 410]
    for center_x in source_centers:
        add_polyline(drawing, [(center_x, 44), (center_x, bus_y)])
    add_polyline(drawing, [(75, bus_y), (410, bus_y)])
    add_polyline_arrow(drawing, [(285, bus_y), (285, 146), (300, 146), (300, 164)])

    return build_figure("Figura 3 - Fluxo de indexação e persistência local.", drawing, styles)


def provider_table(styles: dict[str, ParagraphStyle]):
    data = [
        ["Aspecto", "OpenAI", "Ollama"],
        ["Custo", "Pago por uso de API", "Sem custo por token"],
        ["Qualidade média", "Mais consistente", "Depende do modelo local"],
        ["Infraestrutura", "Serviço externo", "Máquina local ou servidor próprio"],
        ["Latência", "Boa variando com a rede", "Depende de CPU/GPU e contexto"],
        ["Privacidade operacional", "Dados enviados ao provider", "Dados processados localmente"],
        ["Complexidade de setup", "Menor", "Maior"],
    ]
    table = Table(data, colWidths=[4.0 * cm, 5.8 * cm, 5.8 * cm])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), ACCENT_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), FONT_SERIF_BOLD),
                ("FONTNAME", (0, 1), (-1, -1), FONT_SERIF),
                ("FONTSIZE", (0, 0), (-1, -1), 9.5),
                ("LEADING", (0, 0), (-1, -1), 12),
                ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#F8FAFC")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#F8FAFC"), colors.white]),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return KeepTogether(
        [
            Spacer(0, 4),
            table,
            Paragraph("Tabela 1 - Comparativo operacional entre os dois providers suportados.", styles["Caption"]),
            Paragraph("Fonte: Autoria própria, 2026.", styles["Source"]),
        ]
    )


def scope_table(styles: dict[str, ParagraphStyle]):
    data = [
        ["Bloco", "Incluído no estado atual", "Fora do escopo atual"],
        ["Backend", "Fastify, webhooks, admin, retrieval e providers", "Frontend dedicado ou painel web próprio"],
        ["GitHub", "Repositórios públicos e privados acessíveis", "Execução remota de pipelines do repositório"],
        ["Persistência", "JSON local com índices e uso", "Banco relacional e multi-instância"],
        ["Segurança", "Webhook secret, rate limit, allowlist, sanitização", "RBAC fino, SIEM e auditoria corporativa"],
    ]
    table = Table(data, colWidths=[3.0 * cm, 6.6 * cm, 6.4 * cm])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), ACCENT_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), FONT_SERIF_BOLD),
                ("FONTNAME", (0, 1), (-1, -1), FONT_SERIF),
                ("FONTSIZE", (0, 0), (-1, -1), 9.2),
                ("LEADING", (0, 0), (-1, -1), 11),
                ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#F8FAFC")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#F8FAFC"), colors.white]),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return KeepTogether(
        [
            Spacer(0, 4),
            table,
            Paragraph("Tabela 2 - Escopo técnico consolidado da solução atual.", styles["Caption"]),
            Paragraph("Fonte: Autoria própria, 2026.", styles["Source"]),
        ]
    )


def build_cover(styles: dict[str, ParagraphStyle]):
    badge = Table([[Paragraph("PROJETO AIGENTE", styles["CoverBadge"])]], colWidths=[8.2 * cm])
    badge.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), ACCENT_DARK),
                ("BOX", (0, 0), (0, 0), 0.6, ACCENT_DARK),
                ("LEFTPADDING", (0, 0), (0, 0), 12),
                ("RIGHTPADDING", (0, 0), (0, 0), 12),
                ("TOPPADDING", (0, 0), (0, 0), 7),
                ("BOTTOMPADDING", (0, 0), (0, 0), 7),
                ("ALIGN", (0, 0), (0, 0), "CENTER"),
            ]
        )
    )
    top_rule = Table([[""]], colWidths=[5.2 * cm], rowHeights=[0.12 * cm])
    top_rule.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), ACCENT_DARK),
                ("LEFTPADDING", (0, 0), (0, 0), 0),
                ("RIGHTPADDING", (0, 0), (0, 0), 0),
                ("TOPPADDING", (0, 0), (0, 0), 0),
                ("BOTTOMPADDING", (0, 0), (0, 0), 0),
            ]
        )
    )
    return [
        Spacer(0, 3.3 * cm),
        top_rule,
        Spacer(0, 0.45 * cm),
        Paragraph("EQUIPE TÉCNICA DE ENGENHARIA DE SOFTWARE", styles["CoverSmall"]),
        Spacer(0, 1.55 * cm),
        Paragraph("RELATÓRIO TÉCNICO DO AGENTE", styles["CoverBig"]),
        Paragraph("DE TELEGRAM PARA CONSULTA", styles["CoverBig"]),
        Paragraph("DE REPOSITÓRIOS", styles["CoverBig"]),
        Spacer(0, 0.9 * cm),
        badge,
        Spacer(0, 0.75 * cm),
        Paragraph("ARQUITETURA, CAPACIDADES, LIMITAÇÕES E OPERAÇÃO", styles["CoverMedium"]),
        Spacer(0, 0.75 * cm),
        Paragraph(f"Autoria: {AUTHOR}", styles["CoverAuthor"]),
        Spacer(0, 5.15 * cm),
        Paragraph(CITY, styles["CoverSmall"]),
        Spacer(0, 0.2 * cm),
        Paragraph(YEAR, styles["CoverSmall"]),
        PageBreak(),
    ]


def build_toc(styles: dict[str, ParagraphStyle]):
    toc = TableOfContents()
    toc.levelStyles = [
        ParagraphStyle(
            name="TOCLevel1",
            fontName=FONT_SERIF,
            fontSize=10.5,
            leftIndent=14,
            firstLineIndent=-14,
            spaceBefore=4,
            leading=12,
        ),
        ParagraphStyle(
            name="TOCLevel2",
            fontName=FONT_SERIF,
            fontSize=10,
            leftIndent=28,
            firstLineIndent=-14,
            spaceBefore=2,
            leading=11,
        ),
        ParagraphStyle(
            name="TOCLevel3",
            fontName=FONT_SERIF,
            fontSize=9.4,
            leftIndent=42,
            firstLineIndent=-14,
            spaceBefore=1,
            leading=10.5,
        ),
    ]
    return [
        Paragraph("SUMÁRIO", styles["TOCTitle"]),
        Table(
            [["", ""]],
            colWidths=[2.2 * cm, CONTENT_WIDTH - (2.2 * cm)],
            rowHeights=[0.1 * cm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, 0), ACCENT_DARK),
                    ("BACKGROUND", (1, 0), (1, 0), ACCENT_LIGHT),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ]
            ),
        ),
        Spacer(0, 0.25 * cm),
        toc,
        PageBreak(),
    ]


def parse_markdown_to_story(styles: dict[str, ParagraphStyle]):
    text = SOURCE_MD.read_text(encoding="utf-8-sig")
    lines = text.splitlines()
    story = []
    in_code = False
    code_lines: list[str] = []
    skip_summary = False
    mermaid_index = 0
    heading_injections_done: set[str] = set()
    paragraph_buffer: list[str] = []
    bullet_buffer: list[str] = []

    def flush_paragraph():
        nonlocal paragraph_buffer
        if paragraph_buffer:
            content = " ".join(item.strip() for item in paragraph_buffer).strip()
            if content:
                story.append(Paragraph(normalize_inline(content), styles["Body"]))
            paragraph_buffer = []

    def flush_bullets():
        nonlocal bullet_buffer
        if bullet_buffer:
            items = [
                ListItem(Paragraph(normalize_inline(item), styles["Bullet"])) for item in bullet_buffer
            ]
            story.append(ListFlowable(items, bulletType="bullet", leftIndent=0))
            bullet_buffer = []

    for raw_line in lines:
        line = raw_line.rstrip().lstrip("\ufeff")

        if line.startswith("```"):
            flush_paragraph()
            flush_bullets()
            if not in_code:
                in_code = True
                code_lines = []
            else:
                in_code = False
                code_content = "\n".join(code_lines).strip()
                if code_content:
                    if mermaid_index == 0:
                        story.append(architecture_figure(styles))
                    elif mermaid_index == 1:
                        story.append(question_flow_figure(styles))
                    elif mermaid_index == 2:
                        story.append(indexing_figure(styles))
                    mermaid_index += 1
                code_lines = []
            continue

        if in_code:
            code_lines.append(line)
            continue

        heading_match = HEADING_RE.match(line)
        if heading_match:
            flush_paragraph()
            flush_bullets()
            level = len(heading_match.group(1))
            heading_text = heading_match.group(2).strip()
            heading_key = normalize_heading_key(heading_text)

            if level == 1:
                continue

            if heading_key == "sumario":
                skip_summary = True
                continue

            if skip_summary and level <= 2:
                skip_summary = False

            if skip_summary:
                continue

            style_name = {2: "Heading1", 3: "Heading2", 4: "Heading3"}.get(level, "Heading3")
            story.append(build_heading_block(heading_text, style_name, styles))

            if (
                normalize_heading_key(heading_text) == "3. escopo atual da solucao"
                and heading_text not in heading_injections_done
            ):
                story.append(scope_table(styles))
                heading_injections_done.add(heading_text)

            if (
                normalize_heading_key(heading_text) == "12. custos, providers e modos de execucao"
                and heading_text not in heading_injections_done
            ):
                story.append(provider_table(styles))
                heading_injections_done.add(heading_text)
            continue

        if skip_summary:
            continue

        if not line.strip():
            flush_paragraph()
            flush_bullets()
            continue

        if line.startswith("- "):
            flush_paragraph()
            bullet_buffer.append(line[2:].strip())
            continue

        if NUMBERED_RE.match(line):
            flush_paragraph()
            flush_bullets()
            story.append(Paragraph(normalize_inline(line), styles["Body"]))
            continue

        paragraph_buffer.append(line)

    flush_paragraph()
    flush_bullets()
    return story


def build_pdf():
    OUTPUT_PDF.parent.mkdir(parents=True, exist_ok=True)
    register_fonts()
    styles = build_styles()

    doc = ReportDocTemplate(
        str(OUTPUT_PDF),
        pagesize=A4,
        leftMargin=2.5 * cm,
        rightMargin=2.5 * cm,
        topMargin=2.5 * cm,
        bottomMargin=2.0 * cm,
        title=TITLE,
        author=AUTHOR,
        subject=SUBTITLE,
    )

    story = []
    story.extend(build_cover(styles))
    story.extend(build_toc(styles))
    story.extend(parse_markdown_to_story(styles))
    doc.multiBuild(story)


if __name__ == "__main__":
    build_pdf()
