"""Cut real gameplay into a silent H.264 clip for catalog review."""
from argparse import ArgumentParser
from fractions import Fraction
from pathlib import Path
import av

parser = ArgumentParser(description=__doc__)
parser.add_argument("video", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("ranges", nargs="+", help="ordered, non-overlapping start:end times in seconds")
args = parser.parse_args()
cuts = [tuple(map(float, s.split(":"))) for s in args.ranges]
if any(a < 0 or a >= b for a, b in cuts) or any(left[1] > right[0] for left, right in zip(cuts, cuts[1:])):
    raise ValueError("Check segment times")
if sum(b-a for a, b in cuts) > 28:
    raise ValueError("Clip length must be at most 28 seconds")
args.output.parent.mkdir(parents=True, exist_ok=True)
rate = 30
with av.open(str(args.video)) as source, av.open(str(args.output), mode="w", options={"movflags":"+faststart"}) as out:
    stream = source.streams.video[0]
    stream.codec_context.thread_count = 2
    encoder = out.add_stream("libx264", rate=rate)
    encoder.width, encoder.height = stream.width, stream.height
    encoder.pix_fmt = "yuv420p"
    encoder.options = {"crf":"18", "preset":"veryfast", "threads":"2"}
    count = 0
    for start, end in cuts:
        source.seek(int(start / stream.time_base), stream=stream)
        frames = source.decode(video=0)
        frame = next(frames)
        for i in range(round((end-start)*rate)):
            while frame.time < start + i / rate:
                frame = next(frames)
            # Keep source timestamps intact for the next sample.
            final = av.VideoFrame.from_ndarray(frame.to_ndarray(format="yuv420p"), format="yuv420p")
            final.pts, final.time_base = count, Fraction(1, rate)
            count += 1
            for packet in encoder.encode(final):
                out.mux(packet)
    for packet in encoder.encode():
        out.mux(packet)
with av.open(str(args.output)) as check:
    assert len(check.streams.audio) == 0 and len(check.streams.video) == 1
    assert check.streams.video[0].frames == count
    print(args.output, count, "frames", count/rate, "seconds", args.output.stat().st_size, "bytes")
