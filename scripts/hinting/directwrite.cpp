// Feed DirectWrite identical HarfBuzz glyph runs for both builds.
// Compile from an x64 Developer Command Prompt with
// cl /std:c++17 /EHsc directwrite.cpp dwrite.lib
#include <windows.h>
#include <dwrite_3.h>
#include <wrl/client.h>
#include <cstdlib>
#include <filesystem>
#include <string>
#include <fstream>
#include <iostream>
#include <vector>

using Microsoft::WRL::ComPtr;

void check(HRESULT hr, int line) {
    if (FAILED(hr)) {
        std::cerr << "DirectWrite failed with HRESULT " << std::hex << hr << " at line " << std::dec << line << '\n';
        std::exit(1);
    }
}

#define CHECK(call) check((call), __LINE__)

enum class Proof { hints, counters, matched };

int compare(Proof proof) {
    const bool counters = proof == Proof::counters;
    const bool matchedCuts = proof == Proof::matched;
    ComPtr<IDWriteFactory6> factory;
    CHECK(DWriteCreateFactory(DWRITE_FACTORY_TYPE_ISOLATED, __uuidof(IDWriteFactory6),
                              reinterpret_cast<IUnknown**>(factory.GetAddressOf())));

    std::ifstream input(matchedCuts ? "matches.txt" : counters ? "counters.txt" : "runs.txt");
    std::string family;
    int runWeight, count;
    std::string variableName;
    int coordinate = 0;
    constexpr int width = 212, height = 40;
    int samples = 0, changed = 0, variable = 0, staticChanged = 0;
    while ((!matchedCuts || (input >> variableName >> coordinate)) &&
           (input >> family >> runWeight >> count)) {
        std::vector<UINT16> ids(count);
        std::vector<DWRITE_GLYPH_OFFSET> positions(count);
        std::vector<float> advances(count, 0);
        for (int i = 0; i < count; ++i)
            if (!(input >> ids[i] >> positions[i].advanceOffset >> positions[i].ascenderOffset))
                return 1;
        std::vector<BYTE> pixels(2 * width * height * 16, 255);
        for (int side = 0; side < 2; ++side) {
            // Matched cuts show static on the left and the same variable instance on the right.
            const bool instance = matchedCuts && side;
            const int weight = instance ? coordinate : runWeight;
            auto suffix = side || matchedCuts ? "-hinted.otf" : counters ? "-nocounter.otf" : ".otf";
            auto path = std::filesystem::absolute((instance ? variableName : family) + suffix);
            ComPtr<IDWriteFontFile> file;
            CHECK(factory->CreateFontFileReference(path.c_str(), nullptr, &file));
            ComPtr<IDWriteFontResource> resource;
            CHECK(factory->CreateFontResource(file.Get(), 0, &resource));
            DWRITE_FONT_AXIS_VALUE axis{DWRITE_FONT_AXIS_TAG_WEIGHT, float(weight)};
            ComPtr<IDWriteFontFace5> face;
            // A zero in the run file denotes a static face with no design axes.
            CHECK(resource->CreateFontFace(DWRITE_FONT_SIMULATIONS_NONE, weight ? &axis : nullptr,
                                           weight ? 1 : 0, &face));
            std::vector<DWRITE_FONT_AXIS_VALUE> actual(face->GetFontAxisValueCount());
            if (weight) CHECK(face->GetFontAxisValues(actual.data(), UINT32(actual.size())));
            bool matched = false;
            for (auto value : actual)
                if (value.axisTag == axis.axisTag && value.value == axis.value) matched = true;
            if (weight && !matched) {
                std::cerr << "Weight mismatch for " << family << " at " << weight << '\n';
                return 1;
            }
            for (int size = 9; size <= 24; ++size) {
                auto offsets = positions;
                for (auto& p : offsets) {
                    p.advanceOffset *= size;
                    p.ascenderOffset *= size;
                }
                DWRITE_GLYPH_RUN run{face.Get(), float(size), UINT32(count), ids.data(),
                                     advances.data(), offsets.data(), FALSE, 0};
                ComPtr<IDWriteGlyphRunAnalysis> analysis;
                CHECK(static_cast<IDWriteFactory2*>(factory.Get())->CreateGlyphRunAnalysis(
                    &run, nullptr, DWRITE_RENDERING_MODE_NATURAL, DWRITE_MEASURING_MODE_NATURAL,
                    DWRITE_GRID_FIT_MODE_ENABLED, DWRITE_TEXT_ANTIALIAS_MODE_GRAYSCALE,
                    4, 29, &analysis));
                RECT bounds{0, 0, width, height};
                BYTE ink[width * height]{};
                CHECK(analysis->CreateAlphaTexture(DWRITE_TEXTURE_ALIASED_1x1, &bounds,
                                                   ink, sizeof ink));
                bool visible = false, different = false;
                for (int i = 0; i < width * height; ++i) {
                    int at = ((size - 9) * height + i / width) * width * 2 + i % width;
                    pixels[at + side * width] = 255 - ink[i];
                    if (ink[i]) visible = true;
                    if (side && pixels[at] != pixels[at + width]) different = true;
                }
                if (!visible) {
                    std::cerr << "Empty raster for " << family << " at " << weight << ", " << size << " ppem\n";
                    return 1;
                }
                changed += different;
                if (!runWeight) staticChanged += different;
            }
        }
        if (runWeight) variable += 16;
        std::ofstream out(std::string(matchedCuts ? "match-" : counters ? "counter-" : "") + family + "-" + std::to_string(runWeight) + "-" +
                          std::to_string(samples % 2) + ".pgm", std::ios::binary);
        out << "P5\n" << 2 * width << " " << 16 * height << "\n255\n";
        out.write(reinterpret_cast<char*>(pixels.data()), pixels.size());
        if (!out) return 1;
        ++samples;
    }
    if (matchedCuts) {
        std::cout << changed << "/" << samples * 16 << " static pairs differ from the variable instance\n";
        return samples == 60 ? 0 : 1;
    }
    std::cout << (counters ? "Counter masks" : "Embedded hints") << " changed "
              << changed - staticChanged << "/" << variable << " variable pairs and "
              << staticChanged << "/" << samples * 16 - variable << " static pairs\n";
    return variable == 512 && samples == 92 ? 0 : 1;
}

int main() {
    return compare(Proof::hints) || compare(Proof::counters) || compare(Proof::matched);
}
