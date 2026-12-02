"""Hand-crafted vector component curves for the Christmas Edition (Little North Pole)
in the shared 1254px reference coordinate system used by Little Zoo.

Every character is structured with back-to-front layered parts, pivots, surface
detail lines, eyes, and storybook sample palettes so the exact same curves drive:
  1. The 1208x848 printable ArUco colouring sheets (1000x640 drawing box)
  2. Future 3D sculpted Blender meshes and planar UV texture transfer
"""

CHARACTERS = {}


def part(
    name,
    path,
    depth=0.32,
    offset=0.0,
    color='body',
    radius=75,
    mirror=False,
    pivot=None,
    follow=False,
    bilateral=False,
    clipTo=None,
):
    return dict(
        name=name,
        path=path,
        depth=depth,
        offset=offset,
        color=color,
        radius=radius,
        mirror=mirror,
        pivot=pivot,
        follow=follow,
        bilateral=bilateral,
        clipTo=clipTo,
    )


def line(path, color='ink', width=3.0, clipTo=None, afterPart=None):
    return dict(path=path, color=color, width=width, clipTo=clipTo, afterPart=afterPart)


def eye(x, y, rx=14, ry=18):
    return dict(x=x, y=y, rx=rx, ry=ry)


# ---------------------------------------------------------------------------
# 1. SANTA CLAUS (Front view, cheerful open-arms waving pose)
#    ArUco MIP 36h12 marker IDs: 160-163
# ---------------------------------------------------------------------------
CHARACTERS['santa'] = dict(
    label='Santa Claus',
    subtitle='Jolly gift-giver from the North Pole',
    view='front',
    locomotion='biped',
    markerStart=160,
    parts=[
        # Chunky snow boots behind coat hem
        part('LeftBoot', 'M486 882 L584 882 L584 954 C584 986 558 1004 510 1004 L466 1004 C432 1004 422 982 436 958 C448 938 474 934 486 922 Z', 0.16, 0.02, 'boot', 40, pivot=[535, 886]),
        part('RightBoot', 'M670 882 L768 882 L768 922 C780 934 806 938 818 958 C832 982 822 1004 788 1004 L744 1004 C696 1004 670 986 670 954 Z', 0.16, 0.02, 'boot', 40, pivot=[719, 886]),
        # Waving arms behind torso (tucked cleanly into Body and behind Cuffs)
        part('LeftArm', 'M478 564 C418 552 362 526 320 496 L284 564 C334 602 396 634 468 652 Z', 0.16, 0.04, 'suit', 42, pivot=[462, 608]),
        part('RightArm', 'M776 564 C836 552 892 526 934 496 L970 564 C920 602 858 634 786 652 Z', 0.16, 0.04, 'suit', 42, pivot=[792, 608]),
        # Clean thumb-up mittens tucked neatly behind cuffs
        part('LeftMitten', 'M294 552 C254 548 220 518 224 482 C228 448 260 432 292 444 C302 448 308 456 312 466 C320 444 342 446 344 468 C346 484 336 498 326 508 Z', 0.14, -0.01, 'mitten', 34, pivot=[462, 608]),
        part('RightMitten', 'M960 552 C1000 548 1034 518 1030 482 C1026 448 994 432 962 444 C952 448 946 456 942 466 C934 444 912 446 910 468 C908 484 918 498 928 508 Z', 0.14, -0.01, 'mitten', 34, pivot=[792, 608]),
        # Plush rounded cuffs spanning full wrist width cleanly
        part('LeftCuff', 'M312 480 C328 468 352 480 344 502 L306 574 C292 594 264 580 270 558 Z', 0.18, -0.02, 'trim', 28, pivot=[462, 608]),
        part('RightCuff', 'M942 480 C926 468 902 480 910 502 L948 574 C962 594 990 580 984 558 Z', 0.18, -0.02, 'trim', 28, pivot=[792, 608]),
        # Jolly rounded coat body
        part('Body', 'M468 552 C432 612 414 708 416 812 C416 866 436 898 480 902 L774 902 C818 898 838 866 838 812 C840 708 822 612 786 552 C740 520 688 508 627 508 C566 508 514 520 468 552 Z', 0.44, 0.0, 'suit', 92),
        # Center placket & belt mathematically clipped inside Body — zero outer double lines!
        part('CoatCenterTrim', 'M596 600 L658 600 L658 880 L596 880 Z', 0.03, 0.0, 'trim', 24, follow=True, clipTo='Body'),
        part('Belt', 'M396 724 C470 746 548 754 627 754 C706 754 784 746 858 724 L858 784 C784 804 706 810 627 810 C548 810 470 804 396 784 Z', 0.04, -0.02, 'boot', 24, follow=True, clipTo='Body'),
        # Fluffy coat bottom hem trim overlapping lower Body cleanly
        part('CoatHemTrim', 'M412 850 C468 862 548 868 627 868 C706 868 786 862 842 850 C856 848 864 866 858 886 C852 906 832 914 802 916 C746 922 686 924 627 924 C568 924 508 922 452 916 C422 914 402 906 396 886 C390 866 398 848 412 850 Z', 0.06, -0.04, 'trim', 30, follow=True),
        # Golden belt buckle centered cleanly over Belt
        part('BeltBuckle', 'M577 732 Q577 718 591 718 L663 718 Q677 718 677 732 L677 808 Q677 822 663 822 L591 822 Q577 822 577 808 Z', 0.05, -0.04, 'gold', 24, follow=True),
        # Ears behind face
        part('LeftEar', 'M500 398 C474 398 462 422 470 448 C476 468 494 476 512 470 Z', 0.08, 0.06, 'skin', 24),
        part('RightEar', 'M754 398 C780 398 792 422 784 448 C778 468 760 476 742 470 Z', 0.08, 0.06, 'skin', 24),
        # Friendly round head
        part('Head', 'M504 428 C504 352 558 308 627 308 C696 308 750 352 750 428 C750 500 696 544 627 544 C558 544 504 500 504 428 Z', 0.34, 0.0, 'skin', 78),
        # Fluffy scalloped beard
        part('Beard', 'M500 456 C482 490 486 540 508 574 C512 612 544 644 584 646 C600 668 654 668 670 646 C710 644 742 612 746 574 C768 540 772 490 754 456 C732 480 692 494 627 494 C562 494 522 480 500 456 Z', 0.22, -0.14, 'trim', 58),
        # Big cheerful curly moustache
        part('Moustache', 'M627 458 C600 442 560 444 532 464 C512 478 516 504 542 508 C572 512 606 500 627 484 C648 500 682 512 712 508 C738 504 742 478 722 464 C694 444 654 442 627 458 Z', 0.10, -0.22, 'trim', 28),
        # Round jolly nose
        part('Nose', 'M602 440 C602 424 614 414 627 414 C640 414 652 424 652 440 C652 456 640 464 627 464 C614 464 602 456 602 440 Z', 0.12, -0.26, 'cheek', 22),
        # Slouchy Santa hat drooping gently to the right (bottom tucks cleanly behind HatBrim)
        part('HatCrown', 'M502 356 C510 232 584 174 680 184 C760 192 818 242 832 324 C836 346 828 364 808 372 C790 338 774 318 748 318 L748 362 L502 362 Z', 0.28, -0.02, 'suit', 65),
        part('HatPom', 'M794 388 C794 364 814 344 838 344 C862 344 882 364 882 388 C882 412 862 432 838 432 C814 432 794 412 794 388 Z', 0.16, -0.06, 'trim', 34),
        part('HatBrim', 'M486 352 C484 322 512 302 554 300 C602 296 652 296 700 300 C742 302 770 322 768 352 C766 378 738 388 700 382 C652 374 602 374 554 382 C516 388 488 378 486 352 Z', 0.24, -0.10, 'trim', 38),
    ],
    lines=[
        # Boot sole lines mathematically clipped to LeftBoot & RightBoot
        line('M410 978 L600 978', width=2.4, clipTo='LeftBoot', afterPart='LeftBoot'),
        line('M650 978 L840 978', width=2.4, clipTo='RightBoot', afterPart='RightBoot'),
        # Inner buckle frame
        line('M599 742 L655 742 L655 798 L599 798 Z', width=2.8, afterPart='BeltBuckle'),
        # Happy eyebrows
        line('M556 386 Q578 374 598 384', width=3.0),
        line('M656 384 Q676 374 698 386', width=3.0),
        # Warm smile peeking under moustache
        line('M596 518 Q627 540 658 518', width=3.2),
        # Soft rosy cheek arcs
        line('M536 436 Q550 428 564 436', width=2.2),
        line('M690 436 Q704 428 718 436', width=2.2),
    ],
    eyes=[eye(577, 410, 12, 16), eye(677, 410, 12, 16)],
    palette={
        'suit': '#d94848',
        'trim': '#fffaf2',
        'skin': '#f9d5ba',
        'cheek': '#f08a84',
        'boot': '#3d4854',
        'gold': '#f2c14e',
        'mitten': '#3a8c5c',
    },
)


# ---------------------------------------------------------------------------
# 2. REINDEER (Side profile facing RIGHT — matches Zebra / Lion / Buffalo)
#    ArUco MIP 36h12 marker IDs: 164-167
# ---------------------------------------------------------------------------
CHARACTERS['reindeer'] = dict(
    label='Reindeer',
    subtitle='A prancing friend with a glowing nose',
    view='side',
    locomotion='quadruped',
    markerStart=164,
    parts=[
        # Cute fluffy upturned deer tail
        part('Tail', 'M278 556 C240 546 212 518 206 488 C236 480 272 496 294 528 Z', 0.08, 0.0, 'trim', 24),
        # Far legs (cleanly offset in a lively trot pose)
        part('FarHindLeg', 'M378 666 L444 680 L458 794 L490 920 Q496 946 460 952 Q424 956 418 934 L398 814 L360 726 Z', 0.13, 0.18, 'far', 34, pivot=[414, 700]),
        part('FarFrontLeg', 'M708 654 L776 668 L818 800 L852 920 Q858 946 822 952 Q786 956 780 934 L748 814 L690 720 Z', 0.13, 0.18, 'far', 34, pivot=[742, 695]),
        # Far ear cleanly forward-right behind the forehead — zero overlap with AntlerFar!
        part('EarFar', 'M918 378 C932 342 962 320 986 326 C992 350 976 382 944 398 Z', 0.06, 0.12, 'body', 22),
        # Far antler cleanly behind crown, clear of both AntlerNear and EarFar
        part('AntlerFar', 'M874 344 C888 294 920 246 966 212 C980 202 994 216 980 232 C960 254 944 274 938 290 C964 278 992 276 1004 286 C1014 296 1004 312 982 310 C952 308 924 322 904 348 Z', 0.055, 0.14, 'antler', 18),
        # Graceful reindeer body + arched neck + head + continuous near legs (snout tucks into Nose)
        part('Body', 'M278 552 C320 500 412 494 504 510 C562 520 606 516 644 484 C682 452 706 392 742 356 C780 320 834 316 882 338 C928 360 956 396 978 424 C1006 436 1044 446 1068 468 C1084 488 1076 524 1048 544 C1012 570 956 564 908 544 C862 560 826 550 806 532 C796 584 794 652 770 714 L746 820 L748 934 Q748 964 708 964 Q672 964 670 938 L668 824 L654 748 C590 770 506 770 434 748 L394 826 L364 936 Q358 964 320 962 Q284 960 288 932 L316 814 C330 764 294 724 276 672 C256 618 258 578 278 552 Z', 0.34, 0.0, 'body', 74),
        # Plush curved collar cleanly wrapping around the neck (+7px rounded overhang on both sides, ZERO double lines!)
        part('Collar', 'M672 444 C710 492 758 536 814 562 C828 568 826 594 812 606 C800 616 786 616 772 610 C716 584 668 538 634 486 C624 470 634 448 650 442 C660 438 666 440 672 444 Z', 0.08, -0.06, 'collar', 26),
        # Hanging golden jingle bell below Collar
        part('JingleBell', 'M776 618 C776 592 798 574 822 574 C846 574 866 592 866 618 C866 644 846 664 822 664 C798 664 776 644 776 618 Z', 0.12, -0.08, 'gold', 30),
        # Near ear swept back cleanly away from AntlerNear
        part('EarNear', 'M808 402 C766 402 732 378 726 346 C748 332 786 342 820 374 Z', 0.075, -0.22, 'body', 24, mirror=True),
        # Sweeping 3-prong near antler clearly separated from Far antler & Near ear
        part('AntlerNear', 'M818 344 C784 300 758 242 760 186 C762 170 782 170 786 188 C790 216 802 244 818 264 C830 226 852 192 876 178 C892 170 904 186 892 202 C872 228 856 258 850 286 C876 268 906 260 922 270 C934 280 924 298 904 300 C874 304 850 324 842 350 Z', 0.065, -0.18, 'antler', 20),
        # Big cheerful Rudolph nose cleanly capping the snout tip
        part('Nose', 'M1032 476 C1032 452 1052 434 1076 434 C1100 434 1118 452 1118 476 C1118 500 1100 518 1076 518 C1052 518 1032 500 1032 476 Z', 0.14, 0.0, 'nose', 30),
    ],
    lines=[
        # Hoof band lines mathematically clipped to each leg!
        line('M400 916 L510 912', width=2.5, clipTo='FarHindLeg', afterPart='FarHindLeg'),
        line('M760 916 L870 912', width=2.5, clipTo='FarFrontLeg', afterPart='FarFrontLeg'),
        line('M270 924 L384 924', width=2.5, clipTo='Body', afterPart='Body'),
        line('M650 924 L768 924', width=2.5, clipTo='Body', afterPart='Body'),
        # Inner ear detail
        line('M748 358 Q774 364 800 386', width=2.4, afterPart='EarNear'),
        # Friendly smile & eyebrow
        line('M946 534 Q992 548 1034 522', width=2.8),
        line('M896 404 Q916 394 934 402', width=2.8),
        # Jingle bell keyhole slot
        line('M800 628 Q822 640 844 628', width=2.6, afterPart='JingleBell'),
    ],
    eyes=[eye(916, 434, 13, 18)],
    palette={
        'body': '#c58c5d',
        'far': '#a97349',
        'antler': '#e2cba5',
        'trim': '#f6ead6',
        'collar': '#d64545',
        'gold': '#f2c14e',
        'nose': '#e03e3e',
    },
)


# ---------------------------------------------------------------------------
# 3. SNOWMAN (Front view, cheerful 3-tier snowman with jaunty top hat & scarf)
#    ArUco MIP 36h12 marker IDs: 168-171
# ---------------------------------------------------------------------------
CHARACTERS['snowman'] = dict(
    label='Snowman',
    subtitle='A frosty friend who loves snowballs',
    view='front',
    locomotion='bounce',
    markerStart=168,
    parts=[
        # Sturdy storybook wooden branch arms
        part('LeftArm', 'M454 576 L338 518 L286 456 Q272 444 260 456 Q252 468 264 484 L304 528 L244 516 Q226 516 226 534 Q228 550 246 554 L314 562 L276 594 Q264 606 276 620 Q290 630 304 618 L346 574 L446 616 Z', 0.08, 0.04, 'twig', 22, pivot=[450, 596]),
        part('RightArm', 'M800 576 L916 518 L968 456 Q982 444 994 456 Q1002 468 990 484 L950 528 L1010 516 Q1028 516 1028 534 Q1026 550 1008 554 L940 562 L978 594 Q990 606 978 620 Q964 630 950 618 L908 574 L808 616 Z', 0.08, 0.04, 'twig', 22, pivot=[804, 596]),
        # Bottom plump snowball
        part('BottomBall', 'M412 858 C412 752 500 688 627 688 C754 688 842 752 842 858 C842 946 774 1006 627 1006 C480 1006 412 946 412 858 Z', 0.44, 0.0, 'snow', 95),
        # Middle snowball
        part('MiddleBall', 'M456 626 C456 540 530 484 627 484 C724 484 798 540 798 626 C798 708 724 756 627 756 C530 756 456 708 456 626 Z', 0.38, 0.0, 'snow', 85),
        # Head snowball
        part('Head', 'M502 414 C502 340 556 292 627 292 C698 292 752 340 752 414 C752 486 698 532 627 532 C556 532 502 486 502 414 Z', 0.34, 0.0, 'snow', 76),
        # Clean 3-piece scarf: ScarfTail tucked cleanly inside MiddleBall with zero edge tangent!
        part('ScarfTail', 'M708 564 C724 602 738 648 746 696 L682 712 C672 662 662 616 650 574 Z', 0.08, -0.14, 'scarf', 28),
        part('ScarfWrap', 'M514 498 C550 518 588 526 627 526 C666 526 704 518 740 498 C760 490 774 518 762 544 C748 574 700 590 627 590 C554 590 506 574 492 544 C480 518 494 490 514 498 Z', 0.14, -0.16, 'scarf', 34),
        part('ScarfKnot', 'M652 558 C652 536 668 522 690 524 C712 526 724 542 720 564 C716 584 698 594 676 590 C660 586 652 574 652 558 Z', 0.15, -0.18, 'scarf', 22),
        # Three round buttons cleanly inside the snowballs
        part('Button1', 'M608 638 C608 627 616 619 627 619 C638 619 646 627 646 638 C646 649 638 657 627 657 C616 657 608 649 608 638 Z', 0.06, -0.22, 'hat', 15),
        part('Button2', 'M608 706 C608 695 616 687 627 687 C638 687 646 695 646 706 C646 717 638 725 627 725 C616 725 608 717 608 706 Z', 0.06, -0.24, 'hat', 15),
        part('Button3', 'M608 824 C608 813 616 805 627 805 C638 805 646 813 646 824 C646 835 638 843 627 843 C616 843 608 835 608 824 Z', 0.06, -0.26, 'hat', 15),
        # Playful carrot nose pointing to the right
        part('CarrotNose', 'M624 416 C658 416 706 426 738 438 C746 442 746 452 736 456 C702 464 656 468 624 464 C608 462 604 448 606 436 C608 422 614 416 624 416 Z', 0.12, -0.26, 'carrot', 22),
        # Slightly tilted jaunty top hat — HatBand clipped cleanly inside HatCrown and tucked behind HatBrim!
        part('HatCrown', 'M526 322 L552 178 C598 164 678 168 726 190 L718 332 Z', 0.24, -0.02, 'hat', 56),
        part('HatBand', 'M512 276 C580 268 666 274 738 290 L738 338 L512 338 Z', 0.04, -0.04, 'scarf', 24, follow=True, clipTo='HatCrown'),
        part('HatBrim', 'M470 318 C524 298 698 304 776 334 C792 340 788 358 766 360 C688 342 544 336 476 346 C456 348 454 324 470 318 Z', 0.20, -0.08, 'hat', 30),
        # Cute holly leaf & berry tucked into the hat band
        part('HollyLeaf', 'M674 292 C688 266 720 256 746 270 C738 296 710 314 678 306 Z', 0.04, -0.14, 'holly', 18),
        part('HollyBerry', 'M654 296 C654 284 664 276 674 276 C684 276 694 284 694 296 C694 308 684 316 674 316 C664 316 654 308 654 296 Z', 0.05, -0.16, 'berry', 14),
    ],
    lines=[
        # Scarf stripes clipped mathematically to ScarfTail (rendered behind ScarfKnot!)
        line('M648 626 L758 598', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        line('M660 672 L768 644', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        # Fringe tassels starting cleanly ON the bottom edge of ScarfTail (682,712)->(746,696)
        line('M693 709 L698 730', width=2.6, afterPart='ScarfTail'),
        line('M714 704 L719 725', width=2.6, afterPart='ScarfTail'),
        line('M735 699 L740 720', width=2.6, afterPart='ScarfTail'),
        # Carrot ridge marks clipped cleanly inside CarrotNose
        line('M648 416 Q652 440 648 466', width=2.2, clipTo='CarrotNose', afterPart='CarrotNose'),
        line('M682 422 Q686 440 682 462', width=2.2, clipTo='CarrotNose', afterPart='CarrotNose'),
        # Warm smile
        line('M574 474 Q627 506 676 474', width=3.4),
    ],
    eyes=[eye(582, 400, 12, 16), eye(672, 400, 12, 16)],
    palette={
        'snow': '#f5fbff',
        'hat': '#3c4d5c',
        'scarf': '#d94848',
        'carrot': '#f28c38',
        'twig': '#8f6242',
        'holly': '#4a9b60',
        'berry': '#e04141',
    },
)


# ---------------------------------------------------------------------------
# 4. CHRISTMAS ELF (Front view, cheerful workshop helper with curly boots)
#    ArUco MIP 36h12 marker IDs: 172-175
# ---------------------------------------------------------------------------
CHARACTERS['elf'] = dict(
    label='Christmas Elf',
    subtitle='A merry helper from Santa’s workshop',
    view='front',
    locomotion='biped',
    markerStart=172,
    parts=[
        # Striped-ready legs
        part('LeftLeg', 'M532 768 L598 768 L596 922 L536 922 Z', 0.14, 0.02, 'tights', 30, pivot=[566, 772]),
        part('RightLeg', 'M656 768 L722 768 L718 922 L658 922 Z', 0.14, 0.02, 'tights', 30, pivot=[688, 772]),
        # Iconic curled-toe elf boots with folded cuff top
        part('LeftBoot', 'M528 892 L566 910 L604 892 L604 976 C604 996 584 1008 544 1008 L470 1008 C432 1008 408 982 418 948 C424 926 444 920 456 936 C462 946 474 952 496 948 C516 944 524 928 528 892 Z', 0.16, 0.0, 'boot', 36, pivot=[566, 896]),
        part('RightBoot', 'M650 892 L688 910 L726 892 C730 928 738 944 758 948 C780 952 792 946 798 936 C810 920 830 926 836 948 C846 982 822 1008 784 1008 L710 1008 C670 1008 650 996 650 976 Z', 0.16, 0.0, 'boot', 36, pivot=[688, 896]),
        # Tiny boot bells
        part('LeftBootBell', 'M414 912 C414 898 424 888 438 888 C452 888 462 898 462 912 C462 926 452 936 438 936 C424 936 414 926 414 912 Z', 0.08, -0.04, 'gold', 16),
        part('RightBootBell', 'M792 912 C792 898 802 888 816 888 C830 888 840 898 840 912 C840 926 830 936 816 936 C802 936 792 926 792 912 Z', 0.08, -0.04, 'gold', 16),
        # Cheerful waving arms + tucked hands + plush cuffs spanning full wrist
        part('LeftArm', 'M528 566 C468 548 408 518 362 482 L328 536 C380 582 442 614 516 636 Z', 0.14, 0.04, 'tunic', 36, pivot=[510, 600]),
        part('RightArm', 'M726 566 C786 548 846 518 892 482 L926 536 C874 582 812 614 738 636 Z', 0.14, 0.04, 'tunic', 36, pivot=[744, 600]),
        part('LeftHand', 'M334 522 C298 516 274 488 280 456 C286 430 314 420 340 434 C348 438 352 446 354 454 C362 436 380 440 380 458 C380 472 370 484 360 490 Z', 0.12, 0.0, 'skin', 28, pivot=[510, 600]),
        part('RightHand', 'M920 522 C956 516 980 488 974 456 C968 430 940 420 914 434 C906 438 902 446 900 454 C892 436 874 440 874 458 C874 472 884 484 894 490 Z', 0.12, 0.0, 'skin', 28, pivot=[744, 600]),
        part('LeftCuff', 'M352 468 C368 456 388 468 382 488 L344 548 C332 564 308 550 316 530 Z', 0.15, -0.02, 'accent', 24, pivot=[510, 600]),
        part('RightCuff', 'M902 468 C886 456 866 468 872 488 L910 548 C922 564 946 550 938 530 Z', 0.15, -0.02, 'accent', 24, pivot=[744, 600]),
        # Flared elf tunic with scalloped points
        part('Body', 'M516 544 L738 544 C762 624 780 714 784 786 L734 818 L680 784 L627 822 L574 784 L520 818 L470 786 C474 714 492 624 516 544 Z', 0.34, 0.0, 'tunic', 78),
        # Belt mathematically clipped inside Body — ZERO waist double lines!
        part('Belt', 'M468 678 C524 694 576 698 627 698 C678 698 730 694 786 678 L786 728 C730 742 678 746 627 746 C576 746 524 742 468 728 Z', 0.04, -0.02, 'boot', 22, follow=True, clipTo='Body'),
        part('BeltBuckle', 'M585 682 Q585 670 597 670 L657 670 Q669 670 669 682 L669 742 Q669 754 657 754 L597 754 Q585 754 585 742 Z', 0.05, -0.04, 'gold', 22, follow=True),
        # Curved festive elf collar flowing smoothly around the shoulders (zero flat sharp shoulder corners!)
        part('Collar', 'M542 524 C578 538 676 538 712 524 C740 536 758 558 766 590 L708 622 L666 588 L627 632 L588 588 L546 622 L488 590 C496 558 514 536 542 524 Z', 0.08, -0.06, 'accent', 30),
        # Big cute pointed elf ears
        part('LeftEar', 'M508 424 C462 404 420 400 398 416 C414 452 454 478 512 476 Z', 0.08, 0.04, 'skin', 26),
        part('RightEar', 'M746 424 C792 404 834 400 856 416 C840 452 800 478 742 476 Z', 0.08, 0.04, 'skin', 26),
        # Big storybook head
        part('Head', 'M502 434 C502 358 556 312 627 312 C698 312 752 358 752 434 C752 508 698 552 627 552 C556 552 502 508 502 434 Z', 0.34, 0.0, 'skin', 78),
        # Cute swoop of bangs clipped cleanly inside Head — ZERO temple double lines!
        part('HairBangs', 'M494 330 L760 330 L760 388 C728 398 690 382 658 372 C642 388 614 396 590 378 C558 396 522 398 494 388 Z', 0.06, -0.10, 'hair', 24, follow=True, clipTo='Head'),
        # Tall graceful elf hat (bottom tucks cleanly behind HatBrim)
        part('HatCrown', 'M750 364 C744 238 672 162 570 164 C484 166 428 210 402 276 C396 294 408 310 426 312 C454 274 484 256 520 264 C544 304 568 338 594 364 Z', 0.26, -0.02, 'tunic', 62),
        part('HatBell', 'M368 312 C368 290 386 272 408 272 C430 272 448 290 448 312 C448 334 430 352 408 352 C386 352 368 334 368 312 Z', 0.14, -0.06, 'gold', 28),
        part('HatBrim', 'M490 364 C490 332 526 312 627 312 C728 312 764 332 764 364 C764 390 732 396 694 386 C650 376 604 376 560 386 C522 396 490 390 490 364 Z', 0.22, -0.10, 'accent', 34),
    ],
    lines=[
        # Stripe guides clipped mathematically to LeftLeg & RightLeg (drawn behind Boots!)
        line('M520 838 L610 838', width=2.2, clipTo='LeftLeg', afterPart='LeftLeg'),
        line('M520 870 L610 870', width=2.2, clipTo='LeftLeg', afterPart='LeftLeg'),
        line('M644 838 L734 838', width=2.2, clipTo='RightLeg', afterPart='RightLeg'),
        line('M644 870 L734 870', width=2.2, clipTo='RightLeg', afterPart='RightLeg'),
        # Inner buckle
        line('M604 690 L650 690 L650 734 L604 734 Z', width=2.6, afterPart='BeltBuckle'),
        # Inner ear lines
        line('M428 426 Q464 434 494 452', width=2.2, afterPart='LeftEar'),
        line('M826 426 Q790 434 760 452', width=2.2, afterPart='RightEar'),
        # Cute nose & happy wide smile
        line('M618 456 Q627 466 636 456', width=2.8),
        line('M584 486 Q627 522 670 486', width=3.2),
    ],
    eyes=[eye(578, 434, 13, 17), eye(676, 434, 13, 17)],
    palette={
        'tunic': '#3b9b64',
        'accent': '#d94848',
        'skin': '#fad8be',
        'hair': '#b06d3b',
        'tights': '#fff8ec',
        'boot': '#3d4854',
        'gold': '#f2c14e',
    },
)


# ---------------------------------------------------------------------------
# 5. HOLIDAY PENGUIN (Front view, plump penguin in beanie & scarf)
#    ArUco MIP 36h12 marker IDs: 176-179
# ---------------------------------------------------------------------------
CHARACTERS['penguin'] = dict(
    label='Holiday Penguin',
    subtitle='A waddling winter friend ready to slide',
    view='front',
    locomotion='waddle',
    markerStart=176,
    parts=[
        # Cute webbed 3-toe penguin feet at base
        part('LeftFoot', 'M460 916 C434 934 422 962 438 982 C448 994 466 994 478 984 C490 998 514 1000 528 986 C542 996 566 994 578 980 C592 964 590 942 574 924 Z', 0.12, 0.04, 'beak', 34, pivot=[524, 926]),
        part('RightFoot', 'M794 916 C820 934 832 962 816 982 C806 994 788 994 776 984 C764 998 740 1000 726 986 C712 996 688 994 676 980 C662 964 664 942 680 924 Z', 0.12, 0.04, 'beak', 34, pivot=[730, 926]),
        # Outspread penguin flippers
        part('Wing_Left', 'M442 548 C362 590 302 674 300 746 C300 788 334 802 368 780 C406 756 436 704 454 646 Z', 0.10, 0.02, 'coat', 38, pivot=[446, 594]),
        part('Wing_Right', 'M812 548 C892 590 952 674 954 746 C954 788 920 802 886 780 C848 756 818 704 800 646 Z', 0.10, 0.02, 'coat', 38, pivot=[808, 594]),
        # Plump egg/pear-shaped penguin body + head
        part('Body', 'M426 732 C424 612 456 516 488 456 C494 366 548 312 627 312 C706 312 760 366 766 456 C798 516 830 612 828 732 C826 878 756 958 627 958 C498 958 428 878 426 732 Z', 0.44, 0.0, 'coat', 96),
        # Big heart-topped oval belly & face patch
        part('Belly', 'M478 740 C478 640 508 564 532 522 C510 478 514 410 554 388 C584 372 612 388 627 412 C642 388 670 372 700 388 C740 410 744 478 722 522 C746 564 776 640 776 740 C776 854 716 918 627 918 C538 918 478 854 478 740 Z', 0.04, -0.02, 'belly', 76, follow=True),
        # Clean 3-piece winter scarf — ScarfTail emerges strictly from behind ScarfKnot!
        part('ScarfTail', 'M716 582 C738 622 754 670 762 724 L694 740 C684 686 670 638 654 592 Z', 0.08, -0.14, 'scarf', 28),
        part('ScarfWrap', 'M476 520 C524 544 574 552 627 552 C680 552 730 544 778 520 C796 514 804 540 792 566 C776 594 716 610 627 610 C538 610 478 594 462 566 C450 540 458 514 476 520 Z', 0.14, -0.16, 'scarf', 32),
        part('ScarfKnot', 'M656 576 C656 554 672 542 694 544 C716 546 728 562 724 584 C720 602 702 612 680 608 C664 604 656 592 656 576 Z', 0.15, -0.18, 'scarf', 22),
        # Cute rounded penguin beak
        part('Beak', 'M588 464 C606 448 648 448 666 464 C676 474 654 514 627 518 C600 514 578 474 588 464 Z', 0.14, -0.22, 'beak', 24),
        # Cozy pom-pom winter beanie (Crown tucks cleanly behind Brim!)
        part('BeaniePom', 'M584 204 C584 180 604 160 627 160 C650 160 670 180 670 204 C670 228 650 248 627 248 C604 248 584 228 584 204 Z', 0.14, -0.04, 'trim', 30),
        part('BeanieCrown', 'M502 356 C508 260 558 216 627 216 C696 216 746 260 752 356 Z', 0.24, -0.02, 'hat', 58),
        part('BeanieBrim', 'M486 354 C486 324 522 308 627 308 C732 308 768 324 768 354 C768 380 732 390 627 390 C522 390 486 380 486 354 Z', 0.22, -0.08, 'trim', 34),
    ],
    lines=[
        # Scarf stripes clipped mathematically to ScarfTail (drawn behind ScarfKnot!)
        line('M656 646 L768 618', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        line('M670 694 L782 666', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        # Fringe tassels anchored cleanly on the bottom edge of ScarfTail (694,740)->(762,724)
        line('M708 737 L714 760', width=2.5, afterPart='ScarfTail'),
        line('M728 732 L734 755', width=2.5, afterPart='ScarfTail'),
        line('M749 727 L755 750', width=2.5, afterPart='ScarfTail'),
        # Beak smile line
        line('M596 474 Q627 492 658 474', width=2.6, afterPart='Beak'),
        # Beanie cuff rib lines clipped mathematically to BeanieBrim — 0.00px exact fit!
        line('M544 300 L544 398', width=2.2, clipTo='BeanieBrim', afterPart='BeanieBrim'),
        line('M600 300 L600 398', width=2.2, clipTo='BeanieBrim', afterPart='BeanieBrim'),
        line('M654 300 L654 398', width=2.2, clipTo='BeanieBrim', afterPart='BeanieBrim'),
        line('M710 300 L710 398', width=2.2, clipTo='BeanieBrim', afterPart='BeanieBrim'),
    ],
    eyes=[eye(562, 438, 14, 18), eye(692, 438, 14, 18)],
    palette={
        'coat': '#4a5f75',
        'belly': '#fffdf7',
        'beak': '#f3a13b',
        'hat': '#3b8c7d',
        'scarf': '#d94848',
        'trim': '#fff7ea',
    },
)


# ---------------------------------------------------------------------------
# 6. POLAR BEAR (Side profile facing RIGHT — matches Elephant / Rhino / Buffalo)
#    ArUco MIP 36h12 marker IDs: 180-183
# ---------------------------------------------------------------------------
CHARACTERS['polarbear'] = dict(
    label='Polar Bear',
    subtitle='A cozy arctic bear in a winter scarf',
    view='side',
    locomotion='quadruped',
    markerStart=180,
    parts=[
        # Fluffy round pom-pom bear tail
        part('Tail', 'M242 572 C202 566 184 596 196 626 C206 652 240 656 264 636 Z', 0.12, 0.0, 'body', 26),
        # Chunky far legs (cleanly separated in gentle walking stride)
        part('FarHindLeg', 'M366 724 L454 742 L488 912 Q492 942 442 946 Q390 948 384 924 L352 786 Z', 0.17, 0.20, 'far', 40, pivot=[410, 756]),
        part('FarFrontLeg', 'M704 704 L794 722 L842 908 Q848 938 798 944 Q748 948 740 924 L692 784 Z', 0.17, 0.20, 'far', 40, pivot=[748, 746]),
        # Far round bear ear
        part('EarFar', 'M866 410 C866 376 894 358 920 368 C942 378 944 410 924 430 Z', 0.07, 0.12, 'far', 22),
        # Friendly chunky polar bear body + sloped neck + bear snout + continuous near legs
        part('Body', 'M244 568 C272 464 378 408 504 412 C606 414 680 434 754 418 C808 406 864 398 914 420 C958 440 978 474 1004 494 C1038 510 1076 522 1084 554 C1092 588 1064 624 1018 626 C964 630 920 622 878 606 C842 634 816 668 796 710 L752 782 L746 924 Q744 958 686 958 Q622 958 624 926 L628 796 C558 814 476 814 406 794 L374 926 Q368 958 314 956 Q256 954 260 920 L276 802 C282 746 232 694 232 622 Q234 592 244 568 Z', 0.48, 0.0, 'body', 92),
        # Soft muzzle patch mathematically clipped inside Body — ZERO outer snout double line!
        part('Muzzle', 'M1006 486 L1104 486 L1104 640 L990 640 C968 622 960 598 962 570 C964 534 980 502 1006 486 Z', 0.04, 0.0, 'muzzle', 36, follow=True, bilateral=True, clipTo='Body'),
        part('Nose', 'M1044 522 C1062 516 1082 524 1086 540 C1088 554 1074 568 1056 566 C1040 564 1032 544 1044 522 Z', 0.08, 0.0, 'ink', 18),
        # Cozy plush winter scarf cleanly clear of EarNear, wrapping smoothly around neck with zero double lines!
        part('ScarfTail', 'M736 588 C688 624 652 676 636 736 L706 756 C724 700 754 652 786 616 Z', 0.08, -0.26, 'scarf', 28),
        part('ScarfWrap', 'M742 406 C790 462 832 532 872 602 C880 618 866 640 842 644 C818 648 796 642 784 624 C746 562 708 494 676 428 C668 412 686 398 708 398 C724 398 734 400 742 406 Z', 0.10, -0.22, 'scarf', 32),
        part('ScarfKnot', 'M748 566 C770 556 796 568 802 592 C806 612 790 632 768 634 C746 636 730 618 730 594 C730 580 738 570 748 566 Z', 0.12, -0.28, 'scarf', 24),
        # Cute round near bear ear clearly forward of ScarfWrap
        part('EarNear', 'M798 444 C778 420 782 384 810 374 C838 364 866 388 858 422 C852 444 822 458 798 444 Z', 0.08, -0.28, 'body', 24, mirror=True),
    ],
    lines=[
        # Paw toe ticks clipped mathematically inside Body
        line('M330 936 L332 964', width=2.2, clipTo='Body', afterPart='Body'),
        line('M352 936 L354 964', width=2.2, clipTo='Body', afterPart='Body'),
        line('M702 938 L704 966', width=2.2, clipTo='Body', afterPart='Body'),
        line('M724 938 L726 966', width=2.2, clipTo='Body', afterPart='Body'),
        # Scarf stripes clipped mathematically to ScarfTail (rendered behind ScarfKnot!)
        line('M660 644 L768 674', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        line('M638 692 L746 722', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        # Fringe lines anchored cleanly ON the bottom edge of ScarfTail (636,736)->(706,756)
        line('M650 740 L642 764', width=2.5, afterPart='ScarfTail'),
        line('M671 746 L663 770', width=2.5, afterPart='ScarfTail'),
        line('M692 752 L684 776', width=2.5, afterPart='ScarfTail'),
        # Inner ear
        line('M806 424 Q818 394 840 410', width=2.4, afterPart='EarNear'),
        # Friendly bear smile
        line('M968 592 Q1008 614 1052 590', width=3.0),
    ],
    eyes=[eye(924, 504, 13, 17)],
    palette={
        'body': '#f7f5ef',
        'far': '#e3dfd6',
        'muzzle': '#fffcf6',
        'scarf': '#3a86b7',
    },
)


# ---------------------------------------------------------------------------
# 7. GINGERBREAD FRIEND (Front view, classic pillowy bakery cookie character)
#    ArUco MIP 36h12 marker IDs: 184-187
# ---------------------------------------------------------------------------
CHARACTERS['gingerbread'] = dict(
    label='Gingerbread Friend',
    subtitle='A sweet little cookie with wavy icing',
    view='front',
    locomotion='bounce',
    markerStart=184,
    parts=[
        # One smooth, plump, continuous storybook cookie silhouette
        part(
            'Body',
            'M627 216 '
            'C712 216 772 276 772 356 '
            'C772 414 742 456 704 476 '
            'C772 486 856 494 926 510 '
            'C980 522 1004 568 986 610 '
            'C968 650 924 662 872 648 '
            'C822 634 776 626 742 628 '
            'C746 680 762 738 794 824 '
            'C818 890 830 932 802 974 '
            'C776 1012 716 1016 680 976 '
            'C658 952 642 900 627 836 '
            'C612 900 596 952 574 976 '
            'C538 1016 478 1012 452 974 '
            'C424 932 436 890 460 824 '
            'C492 738 508 680 512 628 '
            'C478 626 432 634 382 648 '
            'C330 662 286 650 268 610 '
            'C250 568 274 522 328 510 '
            'C398 494 482 486 550 476 '
            'C512 456 482 414 482 356 '
            'C482 276 542 216 627 216 Z',
            0.22,
            0.0,
            'cookie',
            86,
        ),
        # Wavy icing bands mathematically clipped to Body — ZERO outer double lines!
        part('HeadIcing', 'M500 200 L754 200 L754 278 C726 294 696 274 672 288 C652 298 638 274 627 286 C616 274 602 298 582 288 C558 274 528 294 500 278 Z', 0.04, -0.02, 'icing', 20, follow=True, clipTo='Body'),
        part('LeftWristIcing', 'M348 490 L380 490 C384 518 370 542 376 568 C382 594 368 620 374 664 L340 664 C346 622 332 596 340 570 C346 544 334 518 348 490 Z', 0.04, -0.02, 'icing', 18, follow=True, clipTo='Body'),
        part('RightWristIcing', 'M906 490 L874 490 C870 518 884 542 878 568 C872 594 886 620 880 664 L914 664 C908 622 922 596 914 570 C908 544 920 518 906 490 Z', 0.04, -0.02, 'icing', 18, follow=True, clipTo='Body'),
        part('LeftAnkleIcing', 'M424 892 C456 878 486 900 516 888 C544 878 574 898 606 888 L600 924 C568 934 538 914 510 924 C480 934 450 914 420 928 Z', 0.04, -0.02, 'icing', 18, follow=True, clipTo='Body'),
        part('RightAnkleIcing', 'M830 892 C798 878 768 900 738 888 C710 878 680 898 648 888 L654 924 C686 934 716 914 744 924 C774 934 804 914 834 928 Z', 0.04, -0.02, 'icing', 18, follow=True, clipTo='Body'),
        # Cute candy bow tie
        part('BowTieLeft', 'M618 516 C594 494 556 484 544 504 C532 526 536 560 554 570 C572 580 600 562 618 544 Z', 0.06, -0.04, 'bowtie', 20, follow=True),
        part('BowTieRight', 'M636 516 C660 494 698 484 710 504 C722 526 718 560 700 570 C682 580 654 562 636 544 Z', 0.06, -0.04, 'bowtie', 20, follow=True),
        part('BowTieKnot', 'M606 530 C606 516 615 508 627 508 C639 508 648 516 648 530 C648 544 639 552 627 552 C615 552 606 544 606 530 Z', 0.07, -0.06, 'bowtie', 16, follow=True),
        # Two big candy gumdrop buttons
        part('Button1', 'M597 642 C597 624 610 612 627 612 C644 612 657 624 657 642 C657 660 644 672 627 672 C610 672 597 660 597 642 Z', 0.06, -0.04, 'button1', 20, follow=True),
        part('Button2', 'M597 740 C597 722 610 710 627 710 C644 710 657 722 657 740 C657 758 644 770 627 770 C610 770 597 758 597 740 Z', 0.06, -0.04, 'button2', 20, follow=True),
        # Rosy icing cheeks
        part('CheekLeft', 'M522 396 C522 382 534 374 548 374 C562 374 574 382 574 396 C574 410 562 418 548 418 C534 418 522 410 522 396 Z', 0.02, -0.02, 'cheek', 16, follow=True),
        part('CheekRight', 'M680 396 C680 382 692 374 706 374 C720 374 732 382 732 396 C732 410 720 418 706 418 C692 418 680 410 680 396 Z', 0.02, -0.02, 'cheek', 16, follow=True),
    ],
    lines=[
        # Cute eyebrows & joyful icing smile
        line('M554 328 Q576 316 596 326', width=3.0),
        line('M658 326 Q678 316 700 328', width=3.0),
        line('M574 414 Q627 462 680 414', width=3.8),
    ],
    eyes=[eye(576, 358, 14, 17), eye(678, 358, 14, 17)],
    palette={
        'cookie': '#c9864c',
        'icing': '#fffaf2',
        'bowtie': '#d94848',
        'button1': '#3b9b64',
        'button2': '#e04848',
        'cheek': '#f4a3a3',
    },
)


# ---------------------------------------------------------------------------
# 8. SNOWY OWL (Soaring flight pose facing RIGHT — matches Eagle flight rig!)
#    ArUco MIP 36h12 marker IDs: 188-191
# ---------------------------------------------------------------------------
CHARACTERS['snowyowl'] = dict(
    label='Snowy Owl',
    subtitle='A snowy sky friend gliding over the pines',
    view='side',
    locomotion='flyer',
    markerStart=188,
    parts=[
        # Far sweeping owl wing (rounded soft scalloped primary feathers)
        part(
            'Wing_Far',
            'M788 574 C884 584 996 616 1094 646 C1132 658 1154 680 1126 704 '
            'C1104 722 1064 714 1034 704 C1068 722 1098 746 1076 768 '
            'C1054 790 1004 776 970 760 C1002 786 1018 814 990 830 '
            'C964 844 916 822 886 798 C904 828 898 852 870 854 '
            'C840 856 806 828 784 800 C786 826 768 838 744 824 '
            'L700 784 L718 650 Z',
            0.055,
            0.10,
            'wing',
            52,
            pivot=[754, 628],
        ),
        # Rounded fanned owl tail
        part(
            'Tail',
            'M434 720 C362 740 278 762 232 790 C206 806 218 836 254 834 '
            'C228 850 226 882 260 886 C294 890 330 868 358 852 '
            'C328 878 332 912 364 914 C396 916 436 878 468 846 L508 794 Z',
            0.075,
            0.01,
            'tail',
            38,
        ),
        # Cute tucked fluffy owl feet
        part('Feet', 'M532 824 C512 856 520 886 550 884 C576 882 598 864 606 836 Z', 0.08, -0.02, 'beak', 22),
        # Plump snowy owl body + round fluffy head
        part(
            'Body',
            'M482 594 C544 552 622 544 686 544 '
            'C706 490 738 430 794 402 C846 376 916 392 948 440 '
            'C974 478 972 532 946 574 C920 616 886 644 872 676 '
            'C848 756 776 822 686 846 C590 870 486 848 434 800 '
            'C398 768 400 712 426 664 C442 634 460 610 482 594 Z',
            0.30,
            0.0,
            'body',
            82,
        ),
        # Cozy winter scarf tucked cleanly below FacialDisc and clear of Wing_Near!
        part('ScarfTail', 'M776 632 C740 676 698 716 644 744 L618 698 C666 672 706 638 740 604 Z', 0.05, -0.08, 'scarf', 24, follow=True),
        part('ScarfWrap', 'M676 560 C724 584 794 598 874 602 C892 604 896 630 876 640 C798 638 724 618 666 592 Z', 0.08, -0.10, 'scarf', 26, follow=True),
        part('ScarfKnot', 'M750 612 C756 592 778 584 798 594 C814 604 816 626 802 640 C788 652 764 650 754 634 C748 626 748 618 750 612 Z', 0.10, -0.12, 'scarf', 20, follow=True),
        # Majestic near owl wing sweeping up-left (cleanly covers left root of ScarfWrap with zero protruding nub!)
        part(
            'Wing_Near',
            'M686 558 C628 532 578 462 520 398 C456 328 386 268 320 220 '
            'C286 196 254 222 276 262 C294 294 316 318 336 336 '
            'C294 314 238 286 218 310 C198 334 236 382 284 406 '
            'C244 396 194 388 188 418 C182 448 232 486 286 496 '
            'C244 498 206 510 214 538 C222 566 274 582 326 578 '
            'C294 592 278 616 298 636 C318 656 364 654 404 644 '
            'C386 668 400 694 432 698 C490 704 560 676 620 638 L684 596 Z',
            0.065,
            -0.12,
            'wing',
            62,
            pivot=[642, 578],
        ),
        # Round snowy-owl facial disc cleanly above ScarfWrap
        part('FacialDisc', 'M822 424 C864 406 916 418 940 456 C960 490 952 538 918 560 C882 582 828 572 806 538 C786 504 790 442 822 424 Z', 0.04, -0.02, 'face', 44, follow=True),
        # Sweet curved owl beak centered cleanly between and below both eyes
        part('Beak', 'M874 504 C892 496 914 504 912 524 C910 538 898 548 886 544 C878 534 872 526 864 520 C868 514 872 508 874 504 Z', 0.11, -0.06, 'beak', 24),
    ],
    lines=[
        # Scarf stripes clipped mathematically to ScarfTail (drawn behind ScarfKnot!)
        line('M666 648 L720 716', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        line('M638 674 L692 742', width=2.4, clipTo='ScarfTail', afterPart='ScarfTail'),
        # Fringe lines anchored cleanly ON the bottom edge of ScarfTail (618,698)->(644,744)
        line('M622 706 L602 718', width=2.4, afterPart='ScarfTail'),
        line('M631 721 L611 733', width=2.4, afterPart='ScarfTail'),
        line('M639 736 L619 748', width=2.4, afterPart='ScarfTail'),
        # Cute snowy owl feather fleck crescents on lower belly
        line('M714 766 Q736 782 758 766', width=2.4),
        line('M648 796 Q670 812 692 796', width=2.4),
        line('M556 782 Q578 798 600 782', width=2.4),
        # Soft owl brow tufts above eyes
        line('M824 454 Q844 444 862 458', width=2.8),
        line('M900 456 Q918 446 932 458', width=2.8),
    ],
    eyes=[eye(846, 484, 14, 17), eye(918, 484, 12, 16)],
    palette={
        'body': '#f7f9fc',
        'wing': '#e4edf5',
        'tail': '#dce6f0',
        'face': '#ffffff',
        'beak': '#e8b648',
        'scarf': '#d94848',
    },
)
